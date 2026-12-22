import Foundation
import ActivityKit

/// Shared ActivityKit contract for ṚTA by KARM's Flux Dynamic Island Live Activity.
/// Add this file to BOTH the main iOS app target AND the Widget Extension target.
@available(iOS 16.2, *)
public struct FluxScanAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        /// Whether Flux is actively scanning/monitoring right now.
        public var isScanning: Bool
        /// Short title shown when long-pressing the Dynamic Island (e.g. "Zoho Books · Invoices").
        public var scanTarget: String
        /// Plain-English live detail of what Flux is checking.
        public var scanDetail: String
        /// Progress counter (0 when indeterminate).
        public var itemsChecked: Int
        public var itemsTotal: Int
        /// Pending attention/approval count.
        public var alertCount: Int
        /// "scanning" | "idle" | "alert" | "paused"
        public var status: String
        /// Reliability ladder label from /v1/reliability/ladder (e.g. "L0 Normal").
        public var ladderLabel: String
        /// Epoch seconds when the server last updated this state.
        public var updatedAt: Date

        public init(
            isScanning: Bool,
            scanTarget: String,
            scanDetail: String,
            itemsChecked: Int = 0,
            itemsTotal: Int = 0,
            alertCount: Int = 0,
            status: String = "idle",
            ladderLabel: String = "L0 Normal",
            updatedAt: Date = Date()
        ) {
            self.isScanning = isScanning
            self.scanTarget = scanTarget
            self.scanDetail = scanDetail
            self.itemsChecked = itemsChecked
            self.itemsTotal = itemsTotal
            self.alertCount = alertCount
            self.status = status
            self.ladderLabel = ladderLabel
            self.updatedAt = updatedAt
        }
    }

    public var workspaceName: String
    public var startedAt: Date

    public init(workspaceName: String, startedAt: Date = Date()) {
        self.workspaceName = workspaceName
        self.startedAt = startedAt
    }
}
