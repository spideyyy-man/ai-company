# Workspace confinement acceptance

The project file browser is currently unregistered. Path canonicalization followed by path-based enumeration is vulnerable to changes between the check and use. Rejecting reparse points alone does not establish confinement.

Before registering the browser, the implementation must use operating-system capabilities that bind traversal and enumeration to the approved project root. A successful implementation must fail closed if a requested platform or filesystem cannot provide those guarantees. A filesystem capability limits this browser operation. It does not by itself sandbox worker processes.

Use disposable databases and temporary directories for these checks:

1. An active company linked to the project can list an ordinary project directory. Foreign companies, archived companies and unlinked projects cannot.
2. Absolute paths, parent traversal, Windows alternate data stream syntax and malformed components are rejected. Check drive-relative paths and case-insensitive names explicitly.
3. Directory symlinks, junctions and other reparse points cannot redirect browsing outside the approved root, including when the root or one of its ancestors is replaced.
4. Use synchronization barriers to replace a checked child with a junction immediately before enumeration. Repeated concurrent replacement must never return outside entries. The implementation must continue to hold the relevant handles until enumeration is complete.
5. Cover local drive and UNC roots where supported, rename and deletion contention, inaccessible and missing roots, and very large directories. Unsupported cases must report an error rather than falling back to pathname traversal.
6. Test the actual command boundary and a real desktop flow after registering the feature. Confirm that unrelated company paths and secret contents are not returned in errors.

Do not infer race safety from passing a probabilistic stress test alone. Review handle ownership, sharing flags and each path resolution operation against the target Windows API documentation.

## Status (2026-12-22)

The read-only project file browser is registered as `palace_project_files` and shown as "Browse files" on projects with a connected folder.

- Design: `src-tauri/src/workspace_files.rs` opens every directory from the volume root to the listed folder with `FILE_FLAG_OPEN_REPARSE_POINT` and without `FILE_SHARE_DELETE`, rejects reparse points, checks each handle's final path against the expected path, and enumerates with `GetFileInformationByHandleEx` on the held handle. All handles stay open until enumeration ends.
- Verified by Rust tests (items 2–5): traversal, absolute, drive-relative, stream and reserved names; junctions as child, root and root ancestor; a deterministic barrier showing the checked folder and its ancestors cannot be renamed or removed while held; 40 concurrent junction swaps with no outside entries; folders over 1,000 entries; company scope and path-free errors.
- Verified by `node e2e/project-files.mjs` against a debug build (items 1 and 6): command-boundary escapes and a foreign company are refused without revealing paths, and the desktop flow opens, navigates by keyboard and closes the browser.
- Unsupported and reported as errors: network (UNC) roots and roots inside linked folders.
- Not covered: volume mount and drive-letter changes made by an administrator during a listing, and file contents (the browser lists names only).
