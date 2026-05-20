import paramiko
from pathlib import Path

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')

REMOTE = '/opt/mejoracit/dist-mobile'

# Ensure remote dir exists (never delete it — Docker bind mount breaks if recreated)
_, out, _ = client.exec_command(f'mkdir -p {REMOTE}')
out.channel.recv_exit_status()

# Clear contents but keep the directory inode intact
_, out, _ = client.exec_command(f'find {REMOTE} -mindepth 1 -delete')
out.channel.recv_exit_status()

sftp = client.open_sftp()
dist = Path('dist')
for f in sorted(dist.rglob('*')):
    if f.is_file():
        rel    = f.relative_to(dist)
        remote = f'{REMOTE}/' + rel.as_posix()
        rdir   = remote.rsplit('/', 1)[0]
        _, o2, _ = client.exec_command(f'mkdir -p "{rdir}"')
        o2.channel.recv_exit_status()
        sftp.put(str(f), remote)
        print(f'  uploaded: {rel}')
sftp.close()
client.close()
print('Deploy complete.')
