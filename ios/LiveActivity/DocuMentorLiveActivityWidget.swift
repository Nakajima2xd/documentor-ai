import SwiftUI
#if canImport(WidgetKit) && canImport(ActivityKit)
import WidgetKit
import ActivityKit

@available(iOS 16.2, *)
public struct DocuMentorLiveActivityWidget: Widget {
    public init() {}

    public var body: some WidgetConfiguration {
        ActivityConfiguration(for: DocuMentorActivityAttributes.self) { context in
            // Lock Screen / Notification Banner Live Activity UI (CORIOLIS-inspired in DocuMentor AI Emerald/Gold theme)
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text("DOCUMENTOR AI")
                        .font(.caption2.weight(.heavy))
                        .foregroundColor(Color(red: 0.20, green: 0.83, blue: 0.60))
                    Text(context.attributes.workspaceTitle)
                        .font(.caption2.weight(.semibold))
                        .foregroundColor(.secondary)
                    Spacer()
                    Text(context.state.lastUpdatedIso.prefix(16))
                        .font(.caption2.monospacedDigit())
                        .foregroundColor(.secondary)
                }

                VStack(alignment: .leading, spacing: 4) {
                    Text(context.state.agentName)
                        .font(.subheadline.weight(.bold))
                        .foregroundColor(.white)
                    Text(context.state.summary)
                        .font(.caption)
                        .foregroundColor(.white.opacity(0.85))
                        .lineLimit(2)
                }

                if let prog = context.state.progress {
                    ProgressView(value: min(max(prog, 0.0), 1.0))
                        .tint(Color(red: 0.06, green: 0.73, blue: 0.51))
                } else {
                    ProgressView()
                        .tint(Color(red: 0.06, green: 0.73, blue: 0.51))
                }

                HStack(spacing: 16) {
                    counterCell(value: context.state.completedToday, label: "сделано сегодня")
                    counterCell(value: context.state.inProgressCount, label: "за работой")
                    counterCell(value: context.state.waitingDecisionCount, label: "ждут тебя")
                }
            }
            .padding(14)
            .activityBackgroundTint(Color(red: 0.07, green: 0.08, blue: 0.12))
            .activitySystemActionForegroundColor(.white)
            .widgetURL(URL(string: "https://documentor-career-studio.onrender.com/app#agents"))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Text(context.state.agentName)
                        .font(.caption.weight(.bold))
                        .foregroundColor(.white)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text("\(context.state.waitingDecisionCount) ждут")
                        .font(.caption2.weight(.bold))
                        .foregroundColor(.orange)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(context.state.stage)
                            .font(.caption2)
                            .foregroundColor(.white.opacity(0.9))
                        if let prog = context.state.progress {
                            ProgressView(value: min(max(prog, 0.0), 1.0))
                                .tint(.green)
                        }
                    }
                }
            } compactLeading: {
                Image(systemName: "sparkles")
                    .foregroundColor(.green)
            } compactTrailing: {
                Text("\(context.state.inProgressCount)")
                    .font(.caption2.weight(.bold))
            } minimal: {
                Image(systemName: "bolt.fill")
                    .foregroundColor(.green)
            }
            .widgetURL(URL(string: "https://documentor-career-studio.onrender.com/app#agents"))
        }
    }

    @ViewBuilder
    private func counterCell(value: Int, label: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text("\(value)")
                .font(.title3.weight(.heavy).monospacedDigit())
                .foregroundColor(.white)
            Text(label)
                .font(.caption2)
                .foregroundColor(.white.opacity(0.65))
        }
    }
}
#endif
