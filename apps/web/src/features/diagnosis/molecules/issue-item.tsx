import type { Issue } from "@repo/diagnosis-contract";
import { Badge } from "@repo/ui/atoms";
import { AGREEMENT, LIKELIHOOD } from "../lib/labels";

export function IssueItem({ issue }: { issue: Issue }) {
  const agreement = AGREEMENT[issue.specialist_agreement];
  return (
    <li className="flex flex-col gap-1.5 rounded-lg border bg-background p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="font-medium">{issue.name}</h4>
        <Badge variant={issue.likelihood === "high" ? "destructive" : "neutral"}>
          {LIKELIHOOD[issue.likelihood]}
        </Badge>
        {agreement && <Badge variant="outline">{agreement}</Badge>}
      </div>
      <p className="text-sm text-muted-foreground">{issue.evidence}</p>
    </li>
  );
}
