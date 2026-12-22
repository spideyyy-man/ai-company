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
