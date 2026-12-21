export const installLabel = ({ installs }: { installs: 'restart' | 'installer' }): string =>
  installs === 'installer' ? 'Install update' : 'Restart to update';
