// Storage keys: "<trip_id>/<ms timestamp>-<safe name>". The timestamp keeps uploads with the same name apart.
export const storageName = (fileName: string, now = Date.now()) =>
  `${now}-${fileName.replace(/[^\w.-]+/g, '_').slice(-100) || 'file'}`;

export const displayName = (key: string) => key.replace(/^\d+-/, '');
