import SwiftUI
import WidgetKit
import ActivityKit

// Signal theme colors (deep midnight navy, cool cyan, soft violet, restrained amber)
private extension Color {
    static let rtaNavy = Color(red: 0.04, green: 0.05, blue: 0.10)
    static let rtaCyan = Color(red: 0.22, green: 0.80, blue: 0.86)
    static let rtaViolet = Color(red: 0.62, green: 0.53, blue: 0.96)
    static let rtaAmber = Color(red: 0.87, green: 0.64, blue: 0.34)
    static let rtaRose = Color(red: 0.88, green: 0.36, blue: 0.45)
}

/// Flux orb badge for compactLeading (same visual slot where Apple Music places album art)
/// and minimal (when iOS shares the Dynamic Island alongside Apple Music).
@available(iOS 16.2, *)
private struct FluxOrbBadge: View {
    let status: String
    let size: CGFloat

    private var ringColor: Color {
        switch status {
        case "paused": return .rtaAmber
        case "alert": return .rtaRose
        case "scanning": return .rtaCyan
        default: return .rtaViolet
        }
    }

    var body: some View {
        ZStack {
            Circle()
                .fill(
                    RadialGradient(
                        colors: [ringColor.opacity(0.95), Color.rtaViolet.opacity(0.45), .clear],
                        center: .center,
                        startRadius: 1,
                        endRadius: size * 0.62
                    )
                )
            Image(systemName: "sparkles")
                .font(.system(size: size * 0.48, weight: .semibold))
                .foregroundStyle(.white)
        }
        .frame(width: size, height: size)
        .accessibilityLabel("Flux \(status)")
    }
}

/// Live scanning waveform animation on the opposite side of Flux in the Dynamic Island.
/// Uses TimelineView so SwiftUI renders smoothly inside WidgetKit constraints.
@available(iOS 16.2, *)
private struct LiveScanningWaveform: View {
    let isScanning: Bool
    let status: String

    private var barColor: Color {
        switch status {
        case "paused": return .rtaAmber
        case "alert": return .rtaRose
        default: return .rtaCyan
        }
    }

    var body: some View {
        TimelineView(.animation(minimumInterval: isScanning ? 0.18 : 1.0, paused: !isScanning)) { context in
            let t = context.date.timeIntervalSinceReferenceDate
            HStack(spacing: 2.2) {
                ForEach(0..<4, id: \.self) { idx in
                    let phase = sin(t * 4.2 + Double(idx) * 1.15)
                    let height: CGFloat = isScanning ? CGFloat(6.0 + (phase + 1.0) * 5.0) : 4.0
                    Capsule(style: .continuous)
                        .fill(barColor.opacity(isScanning ? (0.65 + (phase + 1.0) * 0.175) : 0.45))
                        .frame(width: 2.6, height: height)
                }
            }
            .frame(height: 18)
        }
        .accessibilityLabel(isScanning ? "Live scanning active" : "Scanning idle")
    }
}

/// Real iPhone 16 Pro Dynamic Island & Lock Screen Live Activity Widget for Flux.
///
/// NOTE on Apple Music coexistence:
/// iOS owns the Dynamic Island layout when two apps show Live Activities at once.
/// Your app cannot replace Apple Music's own Live Activity slots. Instead, when Music
/// is active, iOS shows one activity in the main pill and the other in the detached
/// `minimal` circle. Inside Flux's own Live Activity:
///   - `compactLeading`: Flux badge (left side)
///   - `compactTrailing`: Live scanning animation (opposite side)
///   - `minimal`: Flux orb badge (stays visible alongside Apple Music)
///   - `expanded` (long-press): Full breakdown of what Flux is currently scanning
@available(iOS 16.2, *)
public struct FluxLiveActivityWidget: Widget {
    public init() {}

    public var body: some WidgetConfiguration {
        ActivityConfiguration(for: FluxScanAttributes.self) { context in
            // Lock Screen / StandBy banner
            FluxLockScreenBanner(context: context)
                .activityBackgroundTint(Color.rtaNavy.opacity(0.94))
                .activitySystemActionForegroundColor(Color.rtaCyan)
        } dynamicIsland: { context in
            DynamicIsland {
                // LONG-PRESS EXPANDED VIEW — Shows exactly what Flux is scanning
                DynamicIslandExpandedRegion(.leading) {
                    HStack(spacing: 6) {
                        FluxOrbBadge(status: context.state.status, size: 24)
                        Text("FLUX")
                            .font(.caption.weight(.bold))
                            .tracking(1.1)
                            .foregroundStyle(.white)
                    }
                    .padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(context.state.status.uppercased())
                        .font(.caption2.weight(.bold))
                        .padding(.horizontal, 7)
                        .padding(.vertical, 3)
                        .background(statusTint(context.state.status).opacity(0.22), in: Capsule())
                        .foregroundStyle(statusTint(context.state.status))
                }
                DynamicIslandExpandedRegion(.center) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(context.state.scanTarget)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.white)
                            .lineLimit(1)
                        Text(context.state.scanDetail)
                            .font(.caption2)
                            .foregroundStyle(.white.opacity(0.76))
                            .lineLimit(2)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 6) {
                        if context.state.itemsTotal > 0 {
                            ProgressView(
                                value: Double(min(context.state.itemsChecked, context.state.itemsTotal)),
                                total: Double(context.state.itemsTotal)
                            )
                            .tint(.rtaCyan)
                        }
                        HStack {
                            Label(
                                context.state.itemsTotal > 0
                                    ? "\(context.state.itemsChecked)/\(context.state.itemsTotal) checked"
                                    : context.state.ladderLabel,
                                systemImage: context.state.isScanning ? "waveform.path.ecg" : "checkmark.shield"
                            )
                            .font(.caption2)
                            .foregroundStyle(.white.opacity(0.75))
                            Spacer()
                            if context.state.alertCount > 0 {
                                Text("\(context.state.alertCount) to review")
                                    .font(.caption2.weight(.semibold))
                                    .foregroundStyle(.rtaAmber)
                            } else {
                                Text(context.state.updatedAt, style: .relative)
                                    .font(.caption2)
                                    .foregroundStyle(.white.opacity(0.55))
                            }
                        }
                    }
                    .padding(.top, 2)
                }
            } compactLeading: {
                // LEFT SLOT (same slot style as Apple Music's badge)
                FluxOrbBadge(status: context.state.status, size: 22)
            } compactTrailing: {
                // OPPOSITE SIDE — Live scanning animation
                LiveScanningWaveform(isScanning: context.state.isScanning, status: context.state.status)
            } minimal: {
                // Detached circle shown when sharing the Island with Apple Music
                FluxOrbBadge(status: context.state.status, size: 20)
            }
            .widgetURL(URL(string: "rta-karm://flux"))
            .keylineTint(.rtaCyan)
        }
    }

    private func statusTint(_ status: String) -> Color {
        switch status {
        case "paused": return .rtaAmber
        case "alert": return .rtaRose
        case "scanning": return .rtaCyan
        default: return .rtaViolet
        }
    }
}

@available(iOS 16.2, *)
private struct FluxLockScreenBanner: View {
    let context: ActivityViewContext<FluxScanAttributes>

    var body: some View {
        HStack(spacing: 12) {
            FluxOrbBadge(status: context.state.status, size: 32)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text("FLUX · \(context.attributes.workspaceName)")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(Color.rtaCyan)
                    Spacer()
                    Text(context.state.ladderLabel)
                        .font(.caption2)
                        .foregroundStyle(.white.opacity(0.6))
                }
                Text(context.state.scanTarget)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.white)
                    .lineLimit(1)
                Text(context.state.scanDetail)
                    .font(.caption2)
                    .foregroundStyle(.white.opacity(0.75))
                    .lineLimit(1)
            }
            LiveScanningWaveform(isScanning: context.state.isScanning, status: context.state.status)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
    }
}
