import Foundation
import ActivityKit
import React

@objc(FluxLiveActivityBridge)
class FluxLiveActivityBridge: NSObject {

    @objc
    static func requiresMainQueueSetup() -> Bool {
        return false
    }

    @objc
    func isSupported(
        _ resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        if #available(iOS 16.2, *) {
            resolve(ActivityAuthorizationInfo().areActivitiesEnabled)
        } else {
            resolve(false)
        }
    }

    @objc
    func startOrUpdate(
        _ payload: NSDictionary,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        guard #available(iOS 16.2, *) else {
            resolve(["ok": false, "reason": "Requires iOS 16.2 or newer"])
            return
        }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            resolve(["ok": false, "reason": "Live Activities disabled in iOS Settings"])
            return
        }

        let workspaceName = (payload["workspaceName"] as? String) ?? "Karm Enterprises"
        let state = FluxScanAttributes.ContentState(
            isScanning: (payload["isScanning"] as? Bool) ?? false,
            scanTarget: (payload["scanTarget"] as? String) ?? "Workspace check",
            scanDetail: (payload["scanDetail"] as? String) ?? "Monitoring live updates",
            itemsChecked: (payload["itemsChecked"] as? Int) ?? 0,
            itemsTotal: (payload["itemsTotal"] as? Int) ?? 0,
            alertCount: (payload["alertCount"] as? Int) ?? 0,
            status: (payload["status"] as? String) ?? "idle",
            ladderLabel: (payload["ladderLabel"] as? String) ?? "L0 Normal",
            updatedAt: Date()
        )

        Task {
            if let existing = Activity<FluxScanAttributes>.activities.first {
                await existing.update(ActivityContent(state: state, staleDate: Date().addingTimeInterval(300)))
                resolve(["ok": true, "mode": "updated", "id": existing.id])
                return
            }
            do {
                let attrs = FluxScanAttributes(workspaceName: workspaceName, startedAt: Date())
                let activity = try Activity<FluxScanAttributes>.request(
                    attributes: attrs,
                    content: ActivityContent(state: state, staleDate: Date().addingTimeInterval(300)),
                    pushType: nil
                )
                resolve(["ok": true, "mode": "started", "id": activity.id])
            } catch {
                reject("LIVE_ACTIVITY_ERROR", error.localizedDescription, error)
            }
        }
    }

    @objc
    func end(
        _ resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        guard #available(iOS 16.2, *) else {
            resolve(["ok": true])
            return
        }
        Task {
            for activity in Activity<FluxScanAttributes>.activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            resolve(["ok": true])
        }
    }
}
