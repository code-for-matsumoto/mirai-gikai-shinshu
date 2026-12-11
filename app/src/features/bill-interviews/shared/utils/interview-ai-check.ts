import type { InterviewAiCheckStatus } from "../types/interview-values.ts";
import { INTERVIEW_AI_CHECK_STALE_MINUTES } from "./interview-settings.ts";

/**
 * 管理画面で「AI の確認をやり直す」を出すか。失敗したもの、または「まだ」のまま
 * INTERVIEW_AI_CHECK_STALE_MINUTES 分より長くたったもの（「送る」のあとの確認が途中で
 * 止まった）。受け付けたばかりの「まだ」は、確認が動いている途中なので出さない。
 */
export function canRetryInterviewAiCheck(
  response: { aiCheckStatus: InterviewAiCheckStatus; submittedAt: string },
  now: Date
): boolean {
  if (response.aiCheckStatus === "failed") {
    return true;
  }
  if (response.aiCheckStatus === "done") {
    return false;
  }
  const submitted = Date.parse(response.submittedAt);
  return (
    Number.isNaN(submitted) ||
    now.getTime() - submitted > INTERVIEW_AI_CHECK_STALE_MINUTES * 60 * 1000
  );
}
