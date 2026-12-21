export function isRecoverableIgnoredPunch(punch: {
  status: string;
  punchType: string | null;
  errorMessage: string | null;
}): boolean {
  if (punch.status !== "IGNORED") return false;
  const isCheckIn = punch.punchType === "0" || punch.punchType === "4";
  if (!isCheckIn) return false;
  return Boolean(
    punch.errorMessage && punch.errorMessage.includes("already open"),
  );
}
