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
- Not covered: volume mount and drive-letter changes made by an administrator during a listing.

### Read-only file viewer

`palace_project_file` returns the text of one file, and file entries in "Browse files" open it in a viewer panel.

- Design: `workspace_files::read` checks company and project access like the listing, pins the parent folder chain with the same handle chain, then opens the file by the pinned parent's expected path plus the validated name with `FILE_FLAG_OPEN_REPARSE_POINT` and without `FILE_SHARE_DELETE`. It rejects folders and reparse points, checks the file's final path against the expected path and reads only from that handle. At most 256 KiB is returned (`truncated` is set beyond that). A NUL byte in the first 8 KiB is reported as "not text"; other bytes are decoded as UTF-8 with replacement characters. Errors do not contain paths.
- Verified by Rust tests: text read with case-insensitive folders, truncation at 256 KiB, binary refusal, folders refused, stream syntax, traversal, absolute and drive-relative names refused, a file inside a junctioned folder refused, foreign and archived companies refused, path-free errors.
- Verified by `node e2e/project-files.mjs` against a debug build: IPC read of README.md, viewer escapes and a foreign company refused without paths, and the desktop flow opens README.md, moves focus to the viewer heading, and closes it with the Close button and with Escape, returning focus to the file button.
- Both were run on Windows 11 on 2026-12-22 and passed (10 `workspace_files` tests).
- Known limits: a hard link inside the project to a file elsewhere on the same volume is read, because a hard link is a real directory entry with the same final path rules; creating one needs write access to the target. UTF-16 text files are reported as not text. Files open for writing by another process may be read mid-write.
