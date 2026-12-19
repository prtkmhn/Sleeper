// The backstop: a real system alarm at your wake time (AlarmKit, iOS 26+). It rings through
// Focus and silent mode even if Lull was closed overnight. Lull's own wake-up music starts
// earlier, in light sleep; once you stop it (you're up), the backstop is called off for the day.
import Foundation
#if canImport(AlarmKit)
import AlarmKit
import SwiftUI

@available(iOS 26.0, *)
struct LullWakeMeta: AlarmMetadata {}
#endif

enum WakeAlarm {
    private static let key = "lull.wakeAlarmID"

    static func schedule(hour: Int, minute: Int) async {
        #if canImport(AlarmKit)
        guard #available(iOS 26.0, *) else { return }
        cancel()
        let m = AlarmManager.shared
        guard (try? await m.requestAuthorization()) == .authorized else { return }
        let alert = AlarmPresentation.Alert(title: "Good morning",
                                            stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "sun.max"),
                                            secondaryButton: nil, secondaryButtonBehavior: nil)
        let attrs = AlarmAttributes<LullWakeMeta>(presentation: AlarmPresentation(alert: alert), metadata: LullWakeMeta(),
                                                  tintColor: Color(red: 0.95, green: 0.7, blue: 0.45))
        let schedule = Alarm.Schedule.relative(.init(time: .init(hour: hour, minute: minute), repeats: .never))
        let id = UUID()
        if (try? await m.schedule(id: id, configuration: .alarm(schedule: schedule, attributes: attrs))) != nil {
            UserDefaults.standard.set(id.uuidString, forKey: key)
        }
        #endif
    }

    /// Re-arms tonight's backstop if the last one already rang or was called off.
    static func ensure(hour: Int, minute: Int) async {
        #if canImport(AlarmKit)
        guard #available(iOS 26.0, *) else { return }
        if let s = UserDefaults.standard.string(forKey: key), let id = UUID(uuidString: s),
           (try? AlarmManager.shared.alarms)?.contains(where: { $0.id == id }) == true { return }
        await schedule(hour: hour, minute: minute)
        #endif
    }

    static func cancel() {
        #if canImport(AlarmKit)
        guard #available(iOS 26.0, *), let s = UserDefaults.standard.string(forKey: key), let id = UUID(uuidString: s) else { return }
        try? AlarmManager.shared.cancel(id: id)
        UserDefaults.standard.removeObject(forKey: key)
        #endif
    }
}
