import Foundation
#if canImport(ActivityKit)
import ActivityKit

@available(iOS 16.1, *)
public struct DocuMentorActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        public var agentName: String
        public var stage: String
        public var progress: Double?
        public var completedToday: Int
        public var inProgressCount: Int
        public var waitingDecisionCount: Int
        public var lastUpdatedIso: String
        public var summary: String

        public init(
            agentName: String,
            stage: String,
            progress: Double?,
            completedToday: Int,
            inProgressCount: Int,
            waitingDecisionCount: Int,
            lastUpdatedIso: String,
            summary: String
        ) {
            self.agentName = agentName
            self.stage = stage
            self.progress = progress
            self.completedToday = completedToday
            self.inProgressCount = inProgressCount
            self.waitingDecisionCount = waitingDecisionCount
            self.lastUpdatedIso = lastUpdatedIso
            self.summary = summary
        }
    }

    public var taskId: String
    public var workspaceTitle: String

    public init(taskId: String, workspaceTitle: String = "Карьерный офис") {
        self.taskId = taskId
        self.workspaceTitle = workspaceTitle
    }
}
#endif
