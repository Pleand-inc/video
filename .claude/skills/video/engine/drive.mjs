// Files that Google Drive keeps online only.
import koffi from "koffi";

// What Claude Code starts may not make Drive fetch a file: reading one fails at once. This lifts that for the process that calls it
// and for the programs it starts. Call it only for a project file or a sound, never where footage is read: Drive would download it.
export function mayFetch() {
  const VNODE_POLICY = 3, PROCESS = 0, FETCH = 2; // IOPOL_TYPE_VFS_MATERIALIZE_DATALESS_FILES, IOPOL_SCOPE_PROCESS, ..._ON
  const failed = koffi.load("/usr/lib/libSystem.B.dylib").func("int setiopolicy_np(int, int, int)")(VNODE_POLICY, PROCESS, FETCH);
  if (failed) throw new Error("macOS did not allow this program to read files that are online only");
}
