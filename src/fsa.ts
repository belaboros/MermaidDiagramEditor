/** File System Access API shapes that are not in lib.dom, shared by open and (later) save. */
export type PermissionHandle = FileSystemFileHandle & {
  queryPermission?: (d: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (d: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
};

export type PickerWindow = Window & {
  showOpenFilePicker?: (o: { types: { accept: Record<string, string[]> }[] }) => Promise<FileSystemFileHandle[]>;
};

export type WritableHandle = FileSystemFileHandle & {
  createWritable?: () => Promise<FileSystemWritableFileStream>;
};
