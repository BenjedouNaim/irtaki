/** iOS and web do not participate in the Android store update policy. */
export async function checkRequiredUpdate(): Promise<boolean> {
  return false;
}
