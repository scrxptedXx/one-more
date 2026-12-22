import UIKit
import Capacitor
import AVFoundation
import CoreHaptics

class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
        ApplicationDelegateProxy.shared.application(application, supportedInterfaceOrientationsFor: window)
    }
}

/// Native feedback bridge for One More.
/// Haptics: Core Haptics patterns with UIFeedbackGenerator fallback.
/// Sound: AVAudioEngine synthesized tones in the ambient session. It respects the Ring/Silent
/// switch, mixes with other apps' audio, and stays silent after headphones or Bluetooth detach.
/// Screen: keeps the display awake while a set is in progress.
@objc(NativeFeedbackPlugin)
public class NativeFeedbackPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeFeedbackPlugin"
    public let jsName = "NativeFeedback"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "impact", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tick", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "snap", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "completion", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "playSound", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setKeepAwake", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getStatus", returnType: CAPPluginReturnPromise)
    ]

    private let supportsCoreHaptics = CHHapticEngine.capabilitiesForHardware().supportsHaptics
    private let audioSampleRate = 44_100.0

    // Main-thread state.
    private var hapticEngine: CHHapticEngine?
    private var hapticEngineRunning = false
    private var audioEngine: AVAudioEngine?
    private var audioPlayer: AVAudioPlayerNode?
    private var repSound: AVAudioPCMBuffer?
    private var completionSound: AVAudioPCMBuffer?
    private var audioSessionConfigured = false
    private var audioRouteSuppressed = false
    private var observers: [NSObjectProtocol] = []
    private var prewarmed = false

    deinit { observers.forEach { NotificationCenter.default.removeObserver($0) } }

    private func onMain(_ work: @escaping () -> Void) {
        if Thread.isMainThread { work() } else { DispatchQueue.main.async(execute: work) }
    }

    private func prewarmIfNeeded() {
        guard !prewarmed else { return }
        prewarmed = true
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in self?.startHapticEngine() })
        observers.append(center.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
            self?.stopHapticEngine()
            self?.stopAudioEngine()
        })
        observers.append(center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            self?.stopHapticEngine()
            self?.stopAudioEngine()
        })
        startHapticEngine()
    }

    // MARK: - Core Haptics

    private func startHapticEngine() {
        guard supportsCoreHaptics else { return }
        if hapticEngine == nil {
            do {
                let engine = try CHHapticEngine()
                engine.playsHapticsOnly = true
                engine.isAutoShutdownEnabled = false
                engine.stoppedHandler = { [weak self] _ in
                    DispatchQueue.main.async { self?.hapticEngineRunning = false }
                }
                engine.resetHandler = { [weak self] in
                    DispatchQueue.main.async {
                        guard let self = self else { return }
                        self.hapticEngine = nil
                        self.hapticEngineRunning = false
                        self.startHapticEngine()
                    }
                }
                hapticEngine = engine
            } catch {
                hapticEngine = nil
                return
            }
        }
        guard let engine = hapticEngine, !hapticEngineRunning else { return }
        do {
            try engine.start()
            hapticEngineRunning = true
        } catch {
            hapticEngineRunning = false
            hapticEngine = nil
        }
    }

    private func stopHapticEngine() {
        hapticEngineRunning = false
        hapticEngine?.stop(completionHandler: nil)
    }

    private func transient(at time: TimeInterval, intensity: Float, sharpness: Float) -> CHHapticEvent {
        let level = min(1, max(0, intensity))
        let crisp = min(1, max(0, sharpness))
        return CHHapticEvent(eventType: .hapticTransient, parameters: [
            CHHapticEventParameter(parameterID: .hapticIntensity, value: level),
            CHHapticEventParameter(parameterID: .hapticSharpness, value: crisp)
        ], relativeTime: time)
    }
    private func continuous(at time: TimeInterval, duration: TimeInterval, intensity: Float, sharpness: Float) -> CHHapticEvent {
        let level = min(1, max(0, intensity))
        let crisp = min(1, max(0, sharpness))
        return CHHapticEvent(eventType: .hapticContinuous, parameters: [
            CHHapticEventParameter(parameterID: .hapticIntensity, value: level),
            CHHapticEventParameter(parameterID: .hapticSharpness, value: crisp)
        ], relativeTime: time, duration: duration)
    }

    private func playHaptic(events: [CHHapticEvent]) -> Bool {
        guard supportsCoreHaptics else { return false }
        startHapticEngine()
        guard let engine = hapticEngine, hapticEngineRunning else { return false }
        do {
            let pattern = try CHHapticPattern(events: events, parameters: [])
            let player = try engine.makePlayer(with: pattern)
            try player.start(atTime: CHHapticTimeImmediate)
            return true
        } catch {
            hapticEngineRunning = false
            hapticEngine?.stop(completionHandler: nil)
            hapticEngine = nil
            return false
        }
    }

    // MARK: - UIKit haptic fallbacks

    private func fallbackImpact(intensity: Float, sharpness: Float) {
        let level = CGFloat(min(1, max(0, intensity)))
        let style: UIImpactFeedbackGenerator.FeedbackStyle
        if intensity >= 0.85 {
            style = .heavy
        } else if intensity >= 0.62 {
            style = .medium
        } else {
            style = .light
        }
        let generator = UIImpactFeedbackGenerator(style: style)
        generator.prepare()
        generator.impactOccurred(intensity: level)
    }

    private func fallbackSelection() {
        let generator = UISelectionFeedbackGenerator()
        generator.prepare()
        generator.selectionChanged()
    }

    private func fallbackCompletion() {
        let first = UIImpactFeedbackGenerator(style: .medium)
        first.prepare()
        first.impactOccurred(intensity: 0.65)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.11) {
            let second = UIImpactFeedbackGenerator(style: .medium)
            second.prepare()
            second.impactOccurred(intensity: 0.84)
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.22) {
            let third = UIImpactFeedbackGenerator(style: .heavy)
            third.prepare()
            third.impactOccurred(intensity: 1.0)
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.38) {
            let note = UINotificationFeedbackGenerator()
            note.prepare()
            note.notificationOccurred(.success)
        }
    }

    // MARK: - Plugin methods: haptics

    @objc func impact(_ call: CAPPluginCall) {
        let intensity = Float(call.getDouble("intensity") ?? 1.0)
        let sharpness = Float(call.getDouble("sharpness") ?? 0.85)
        onMain {
            self.prewarmIfNeeded()
            if !self.playHaptic(events: [self.transient(at: 0, intensity: intensity, sharpness: sharpness)]) {
                self.fallbackImpact(intensity: intensity, sharpness: sharpness)
            }
        }
        call.resolve()
    }

    @objc func tick(_ call: CAPPluginCall) {
        let intensity = Float(call.getDouble("intensity") ?? 0.65)
        let sharpness = Float(call.getDouble("sharpness") ?? 0.95)
        onMain {
            self.prewarmIfNeeded()
            if !self.playHaptic(events: [self.transient(at: 0, intensity: intensity, sharpness: sharpness)]) {
                self.fallbackSelection()
            }
        }
        call.resolve()
    }

    @objc func snap(_ call: CAPPluginCall) {
        let intensity = Float(call.getDouble("intensity") ?? 0.9)
        let sharpness = Float(call.getDouble("sharpness") ?? 0.65)
        onMain {
            self.prewarmIfNeeded()
            let events = [
                self.transient(at: 0, intensity: intensity, sharpness: sharpness),
                self.continuous(at: 0, duration: 0.05, intensity: intensity * 0.55, sharpness: 0.35)
            ]
            if !self.playHaptic(events: events) {
                self.fallbackImpact(intensity: intensity, sharpness: sharpness)
            }
        }
        call.resolve()
    }

    @objc func completion(_ call: CAPPluginCall) {
        onMain {
            self.prewarmIfNeeded()
            // Three escalating impacts, then a deep final pulse.
            let events = [
                self.transient(at: 0.00, intensity: 0.55, sharpness: 0.55),
                self.transient(at: 0.11, intensity: 0.78, sharpness: 0.68),
                self.transient(at: 0.22, intensity: 1.00, sharpness: 0.80),
                self.transient(at: 0.38, intensity: 1.00, sharpness: 0.50),
                self.continuous(at: 0.38, duration: 0.30, intensity: 0.95, sharpness: 0.24)
            ]
            if !self.playHaptic(events: events) {
                self.fallbackCompletion()
            }
        }
        call.resolve()
    }

    // MARK: - Audio

    private func configureAudioSessionIfNeeded() {
        guard !audioSessionConfigured else { return }
        audioSessionConfigured = true
        let session = AVAudioSession.sharedInstance()
        do {
            // Ambient respects the Ring/Silent switch and mixes with other apps' audio.
            try session.setCategory(.ambient, mode: .default)
            try session.setActive(true)
        } catch {
            // Keep going: the rest of the app still works if audio setup fails.
        }

        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] notification in
            guard let self = self else { return }
            guard let raw = (notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? NSNumber)?.uintValue,
                  let reason = AVAudioSession.RouteChangeReason(rawValue: raw) else { return }
            switch reason {
            case .oldDeviceUnavailable:
                // Headphones or Bluetooth went away. Do not jump to the built-in speaker.
                self.audioRouteSuppressed = true
                self.audioPlayer?.stop()
            case .newDeviceAvailable, .override:
                let outputs = AVAudioSession.sharedInstance().currentRoute.outputs
                if outputs.contains(where: { NativeFeedbackPlugin.isExternalOutput($0.portType) }) { self.audioRouteSuppressed = false }
            default:
                break
            }
        })
        observers.append(center.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: .main) { [weak self] _ in
            guard let self = self else { return }
            self.audioPlayer?.stop()
            self.audioEngine?.stop()
            self.audioEngine = nil
            self.audioPlayer = nil
        })
    }

    private static func isExternalOutput(_ portType: AVAudioSession.Port) -> Bool {
        switch portType {
        case .headphones, .bluetoothA2DP, .bluetoothHFP, .bluetoothLE, .usbAudio, .airPlay, .carAudio, .lineOut:
            return true
        default:
            return false
        }
    }

    private func stopAudioEngine() {
        audioPlayer?.stop()
        audioEngine?.stop()
    }

    private func ensureAudioEngine() -> Bool {
        configureAudioSessionIfNeeded()
        try? AVAudioSession.sharedInstance().setActive(true)

        if audioEngine == nil {
            let engine = AVAudioEngine()
            let player = AVAudioPlayerNode()
            guard let format = AVAudioFormat(standardFormatWithSampleRate: audioSampleRate, channels: 1) else { return false }
            engine.attach(player)
            engine.connect(player, to: engine.mainMixerNode, format: format)
            audioEngine = engine
            audioPlayer = player
        }
        guard let engine = audioEngine, audioPlayer != nil else { return false }
        if !engine.isRunning {
            do { try engine.start() } catch { return false }
        }
        return true
    }

    private func playSound(kind: String) {
        guard ensureAudioEngine(), let player = audioPlayer else { return }
        let buffer: AVAudioPCMBuffer?
        if kind == "complete" {
            if completionSound == nil { completionSound = makeCompletionBuffer() }
            buffer = completionSound
        } else {
            if repSound == nil { repSound = makeRepBuffer() }
            buffer = repSound
        }
        guard let buffer = buffer else { return }
        player.scheduleBuffer(buffer, at: nil, options: .interrupts, completionHandler: nil)
        player.play()
    }

    /// Short glassy ping for each rep: quick attack, fast decay, soft noise transient.
    private func makeRepBuffer() -> AVAudioPCMBuffer? {
        let duration = 0.09
        let frameCount = AVAudioFrameCount(audioSampleRate * duration)
        guard
            let format = AVAudioFormat(standardFormatWithSampleRate: audioSampleRate, channels: 1),
            let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frameCount),
            let samples = buffer.floatChannelData?[0]
        else { return nil }
        buffer.frameLength = frameCount

        var noiseState: UInt32 = 0x9E37_79B9
        func noise() -> Double {
            noiseState = noiseState &* 1_664_525 &+ 1_013_904_223
            return Double(noiseState >> 8) / Double(0xFF_FFFF) * 2.0 - 1.0
        }
        for index in 0..<Int(frameCount) {
            let t = Double(index) / audioSampleRate
            let attack = min(1.0, t / 0.0012)
            let bodyEnvelope = exp(-t * 62.0)
            let shimmerEnvelope = exp(-t * 105.0)
            let clickEnvelope = max(0.0, 1.0 - t / 0.0035)
            let body = sin(2.0 * Double.pi * 1318.51 * t) * 0.52 + sin(2.0 * Double.pi * 1975.53 * t) * 0.26
            let shimmer = sin(2.0 * Double.pi * 2637.02 * t) * 0.12 * shimmerEnvelope
            let click = noise() * 0.20 * clickEnvelope * clickEnvelope
            samples[index] = Float(max(-1.0, min(1.0, (body * bodyEnvelope + shimmer + click) * attack * 0.36)))
        }
        return buffer
    }

    /// Short ascending chime: D6, G6, B6, D7 with a soft octave shimmer.
    private func makeCompletionBuffer() -> AVAudioPCMBuffer? {
        let duration = 1.05
        let frameCount = AVAudioFrameCount(audioSampleRate * duration)
        guard
            let format = AVAudioFormat(standardFormatWithSampleRate: audioSampleRate, channels: 1),
            let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frameCount),
            let samples = buffer.floatChannelData?[0]
        else { return nil }
        buffer.frameLength = frameCount

        let notes: [(frequency: Double, start: Double, level: Double)] = [
            (1174.66, 0.00, 0.36), (1567.98, 0.085, 0.38), (1975.53, 0.17, 0.40), (2349.32, 0.27, 0.48)
        ]
        for index in 0..<Int(frameCount) {
            let t = Double(index) / audioSampleRate
            var value = 0.0
            for note in notes {
                let local = t - note.start
                if local < 0 { continue }
                let attack = min(1.0, local / 0.004)
                let envelope = exp(-local * 6.8)
                let fundamental = sin(2.0 * Double.pi * note.frequency * local)
                let octave = sin(2.0 * Double.pi * note.frequency * 2.0 * local) * 0.24 * exp(-local * 12.0)
                value += (fundamental + octave) * envelope * attack * note.level
            }
            samples[index] = Float(max(-1.0, min(1.0, value * 0.62)))
        }
        return buffer
    }

    // MARK: - Plugin methods: sound, screen, status

    @objc func playSound(_ call: CAPPluginCall) {
        let kind = call.getString("kind") ?? "rep"
        let resume = call.getBool("resume") ?? false
        onMain {
            self.prewarmIfNeeded()
            if resume { self.audioRouteSuppressed = false }
            guard !self.audioRouteSuppressed else { return }
            self.playSound(kind: kind)
        }
        call.resolve()
    }

    @objc func setKeepAwake(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? false
        onMain { UIApplication.shared.isIdleTimerDisabled = enabled }
        call.resolve()
    }

    @objc func getStatus(_ call: CAPPluginCall) {
        onMain {
            self.prewarmIfNeeded()
            call.resolve([
                "haptics": self.supportsCoreHaptics ? "core" : "basic",
                "sound": true,
                "keepAwake": true
            ])
        }
    }
}
