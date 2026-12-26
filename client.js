window.__ModuleLoader__.load({
  id: 'dsh-sync-courier',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useMemo, useRef, useState } = React;

    const NS = 'dsh-sync-courier';
    const PANEL_ID = 'dsh-sync-courier';
    const API = '/dsh-sync-courier/api';

    const zh = {
      'nav.label': '插件同步',
      'page.title': '插件同步',
      'page.subtitle.setup': '用你自己的私有 GitHub 仓库，让多台电脑的第三方插件保持一致。',
      'page.subtitle.connected': '本机的新增和删除会自动发布；另一台电脑打开 DSH 后会按同一份清单同步。',
      'back.label': '返回',
      'back.title': '返回 DSH 主页',
      'back.failed': '无法返回主页：布局服务不可用',
      'common.refresh': '刷新',
      'common.loading': '正在读取同步状态…',
      'common.error': '读取状态失败：{message}',
      'status.loading': '读取中',
      'status.connected': '自动同步中',
      'status.paused': '自动同步已暂停',
      'status.preview': '自动发布中 · 仅预览',
      'status.syncing': '正在同步',
      'status.error': '同步异常',
      'status.disconnected': '尚未连接',
      'setup.eyebrow': 'DSH · 多电脑插件同步',
      'setup.title': '在这台电脑装，\n到另一台自动跟上。',
      'setup.lead': '两台电脑都安装这个同步器，并连接同一个私有 GitHub 仓库。之后你只需要照常安装或删除插件。',
      'setup.step1.title': '连接一次',
      'setup.step1.desc': '在本机填写仓库和 Token，另一台电脑连接同一个仓库。',
      'setup.step2.title': '自动发布',
      'setup.step2.desc': '新装或删除第三方插件后，几秒内写入仓库。不上传插件配置、密钥或聊天记录。',
      'setup.step3.title': '照常打开',
      'setup.step3.desc': '另一台电脑打开 DSH 就自动对齐：该装的装上，该删的卸载。',
      'setup.private': '只使用自己的私有仓库。同步文件包含插件名称、版本、安装来源、启用值，以及设备名称、平台、DSH 版本、随机设备 ID 和更新时间；不包含插件配置、密钥、聊天或本地路径。',
      'setup.formTitle': '连接私有 GitHub 仓库',
      'setup.formDesc': '推荐新建一个空的私有仓库，专门存放同步清单。',
      'repo.label': '仓库',
      'repo.placeholder': '你的用户名/dsh-sync-courier-data',
      'repo.hint': '填写 owner/repo，也支持粘贴 GitHub 仓库链接。',
      'token.label': 'GitHub Token',
      'token.placeholder': 'github_pat_… 或 ghp_…',
      'token.hint': '仅保存在本机 DSH 凭据库，保存后不会再显示。',
      'device.label': '这台电脑的名称',
      'device.placeholder': '例如：书房电脑',
      'device.hint': '只显示在私有仓库的同步清单和本机面板里。',
      'switch.sync.title': '自动发布并检查',
      'switch.sync.desc': '本机插件变化后自动发布；打开 DSH 时立即拉取，运行期间每分钟检查一次。',
      'switch.apply.title': '自动应用新增和删除',
      'switch.apply.desc': '远端新增就安装，远端删除就卸载。关闭后本机变化仍会发布，但远端差异只预览，点「立即同步」才执行。',
      'setup.consent.title': '允许自动卸载这台电脑的插件',
      'setup.consent.body': '我知道：开启后，另一台已连接电脑删除插件时，这台电脑会直接卸载对应的第三方插件。因此只连接我自己的私有仓库。',
      'setup.previewMode': '当前为仅预览：连接后不会自动安装或卸载。本机变化仍会发布到仓库，远端差异要等你点「立即同步」才会应用。',
      'setup.needConsent': '请先勾选确认允许自动卸载，或关闭「自动应用新增和删除」。',
      'setup.connect': '连接并开始同步',
      'setup.connecting': '正在验证 GitHub 权限…',
      'setup.needRepo': '请先填写仓库，例如 owner/repo。',
      'setup.needToken': '请先填写 GitHub Token。',
      'setup.needName': '请填写这台电脑的名称。',
      'setup.guideTitle': '第一次连接前，准备两样东西',
      'setup.repoLink': '在 GitHub 创建私有仓库',
      'setup.repoDesc': '可见性选 Private，不需要添加 README；名字可以自己取。',
      'setup.tokenLink': '创建 Fine-grained PAT',
      'setup.tokenDesc': '建议仅授权这一个仓库，并在 Repository permissions 里把 Contents 设为 Read and write。经典 PAT 勾选 repo 也可以。',
      'setup.tokenExpiry': 'Token 有有效期。若之后提示 Token 无效或已过期，请断开连接，换一个新 Token 重新连接；远端清单和本机插件不会因此丢失。',
      'setup.overwriteHint': '同步文件名为 dsh-sync-courier.json。仓库里已有同名文件但不是本插件格式时，会拒绝读取或覆盖。',
      'setup.tokenNote': '不要在聊天里粘贴 Token。它只提交给本机 DSH，并由本机直接访问 GitHub。',
      'conn.eyebrow': '已连接私有仓库',
      'conn.account': 'GitHub 账号 {account}',
      'conn.lastSync': '上次成功同步：{time}',
      'conn.never': '尚未完成',
      'conn.syncNow': '立即同步',
      'conn.syncing': '同步中…',
      'conn.disconnect': '断开连接',
      'conn.confirmTitle': '确认断开这个同步仓库？',
      'conn.confirm': '确认断开',
      'conn.cancel': '取消',
      'conn.disconnectHint': '本机插件保持不变，但不再自动发布或拉取。',
      'conn.privacy': '同步文件只含第三方插件名称、版本、安装来源、启用值，以及设备名、平台、DSH 版本、随机设备 ID 和更新时间。Token 仅保存在本机，不会写入仓库。',
      'progress.checking': '正在检查仓库和本机插件…',
      'progress.pushing': '正在发布本机变更…',
      'progress.pulling': '正在读取远端清单…',
      'progress.installing': '正在安装 {current}/{total}：{name}',
      'progress.removing': '正在卸载 {current}/{total}：{name}',
      'banner.pausedTitle': '自动同步已暂停',
      'banner.pausedBody': '本机和远端的更改不会自动交换。点「立即同步」可手动同步一次。',
      'banner.lastError': '上次失败原因：{message}',
      'banner.errorTitle': '上次同步没有完成',
      'banner.errorRetry': '自动同步会继续重试；你也可以点「立即同步」立即重试。',
      'banner.tokenExpired': 'Token 可能已过期。请断开连接，生成新的 Token 后重新连接。',
      'banner.previewTitle': '自动应用已关闭',
      'banner.previewBody': '本机插件变化仍会发布到私有仓库；远端的新增和删除只显示在同步计划里，不会在这台电脑执行。点「立即同步」才会应用。',
      'banner.waitingTitle': '等待首次同步',
      'banner.waitingBody': '启动后的自动同步即将开始，稍等片刻。',
      'stats.local': '本机可同步插件',
      'stats.remote': '远端清单',
      'stats.pending': '待处理变更',
      'stats.devices': '已记录电脑',
      'plan.title': '同步计划',
      'plan.subtitle.autoOn': '新增会安装，远端已删除的会卸载。',
      'plan.subtitle.autoOff': '自动应用已关闭，下面只是预览；点「立即同步」才会执行。',
      'plan.loading': '首次同步尚未完成，稍后这里会显示两边的差异。',
      'plan.waitingApply': '清单已是最新，同步正在处理本机差异。',
      'plan.clean': '本机与远端的插件集合一致。',
      'plan.toInstall': '待安装',
      'plan.toRemove': '待卸载',
      'plan.versionDiff': '版本不同',
      'plan.updateHint': '版本不同不会自动覆盖本机已有的插件。',
      'plan.chip.install': '安装',
      'plan.chip.remove': '卸载',
      'plan.chip.update': '版本不同',
      'plan.removeMeta': '远端已删除，将从这台电脑卸载',
      'plan.remoteMeta': '远端共 {plugins} 个插件 · 清单修订 r{revision}',
      'local.title': '本机可同步插件',
      'local.subtitle': '仅第三方插件；官方组件、本机路径链接插件和同步器本身不会进入清单。',
      'local.empty': '这台电脑还没有可同步的第三方插件。',
      'local.skipped': '已跳过：{local} 个本地链接，{official} 个官方/内置，{unsupported} 个格式不支持。',
      'local.disabled': '已停用',
      'local.readError': '读取本机插件清单失败：{message}',
      'kinds.registry': 'npm 源',
      'kinds.git': 'Git 仓库',
      'kinds.url': '下载包',
      'prefs.title': '自动同步',
      'prefs.subtitle': '本机变化即发布；打开 DSH 时立即同步，运行中每分钟检查一次。',
      'prefs.autoSync.title': '自动发布并检查',
      'prefs.autoSync.desc': '关闭后不再自动上传或拉取，仍可手动同步。',
      'prefs.autoInstall.title': '自动应用新增和删除',
      'prefs.autoInstall.desc': '开启后自动安装远端新增插件、卸载远端已删除插件；关闭后本机变化仍会发布，远端差异只预览，手动同步才执行。',
      'prefs.confirmTitle': '确认开启并自动卸载？',
      'prefs.confirmBody': '开启后，下面这些插件会在下一次同步时按远端清单自动卸载：{names}。只在你确认它们应当删除时继续。',
      'prefs.confirm': '确认开启',
      'prefs.cancel': '取消',
      'devices.title': '已记录的电脑',
      'devices.subtitle': '共享同一仓库的电脑会出现在这里。',
      'devices.empty': '完成首次同步后，这里会出现电脑记录。',
      'devices.this': '本机',
      'devices.last': '最近发布：{time}',
      'history.title': '最近活动',
      'history.clear': '清空记录',
      'history.empty': '还没有同步活动。',
      'history.kind.connect': '连接',
      'history.kind.disconnect': '断开',
      'history.kind.push': '发布',
      'history.kind.install': '安装',
      'history.kind.remove': '卸载',
      'history.kind.error': '异常',
      'history.connected': '已连接 {repo}（GitHub 账号 {account}）',
      'history.disconnected': '已断开同步仓库；本机插件保持不变。',
      'history.push': '已发布变更：新增 {added}，更新 {updated}，卸载 {removed}',
      'history.installed': '已安装 {installed} 个插件',
      'history.installPartial': '已安装 {installed} 个，{failed} 个安装失败',
      'history.installFailed': '有 {failed} 个插件安装失败',
      'history.removed': '已卸载 {removed} 个插件',
      'history.removePartial': '已卸载 {removed} 个，{failed} 个卸载失败',
      'history.removeFailed': '有 {failed} 个插件卸载失败',
      'history.reinstallHint': '误删了？在本机重新安装对应插件即可撤销删除，并会再次同步到其它电脑。',
      'toast.connected': '已连接，正在首次同步…',
      'toast.disconnected': '已断开连接',
      'toast.syncStarted': '已开始同步',
      'toast.historyCleared': '活动记录已清空',
      'toast.failed': '操作失败',
      'error.invalid-repo': '仓库地址格式不正确，请使用 owner/repo。',
      'error.invalid-token': '请填写有效的 GitHub Token。',
      'error.consent-required': '请先确认允许自动卸载，或关闭「自动应用新增和删除」。',
      'error.github-unauthorized': 'GitHub Token 无效或已过期，请断开连接后用新 Token 重新连接。',
      'error.github-not-found': '找不到仓库或没有访问权限，请检查仓库地址及 Token 权限。',
      'error.github-forbidden': 'GitHub 拒绝访问，请给 Token 该仓库 Contents 的读写权限。',
      'error.github-rate-limit': 'GitHub API 请求次数已达上限，请稍后再试。',
      'error.github-timeout': '连接 GitHub 超时，请检查网络后重试。',
      'error.github-network': '无法连接 GitHub，请检查网络后重试。',
      'error.github-conflict': '写入 GitHub 时发生冲突，自动同步会重试。',
      'error.github-response': 'GitHub 返回了无法识别的响应，请稍后重试。',
      'error.github-file-invalid': '仓库里的同步文件不是普通文件或格式异常，已拒绝读取。',
      'error.remote-invalid': '远端同步文件格式无效或含有不安全的安装来源，已拒绝读取且未修改。',
      'error.remote-too-large': '远端同步文件超过大小限制，已拒绝读取。',
      'error.apply-failed': '部分插件变更没有成功，请查看最近活动后重试。',
      'error.install-failed': '部分插件安装失败，请查看最近活动后重试。',
      'error.not-connected': '请先连接同步仓库。',
      'error.busy': '正在同步，请稍候再试。',
      'error.no-plugin-manager': '插件管理器不可用，无法修改插件。',
      'error.invalid-setting': '设置值无效。',
      'error.invalid-device-name': '设备名称无效。',
      'error.bad-json': '请求格式不正确。',
      'error.body-too-large': '请求内容过大。',
      'error.unknown-action': '未知操作。',
      'error.local-request': '无法连接本机同步服务，请刷新后重试。',
      'error.sync-failed': '同步失败，请稍后重试。',
    };

    const en = {
      'nav.label': 'Plugin sync',
      'page.title': 'Plugin sync',
      'page.subtitle.setup': 'Keep third-party plugins in sync across your computers with your own private GitHub repository.',
      'page.subtitle.connected': 'Local additions and removals publish automatically; another computer reconciles against the same inventory when DSH opens.',
      'back.label': 'Back',
      'back.title': 'Back to DSH home',
      'back.failed': 'Could not return home: the layout service is unavailable',
      'common.refresh': 'Refresh',
      'common.loading': 'Loading sync status…',
      'common.error': 'Could not load status: {message}',
      'status.loading': 'Loading',
      'status.connected': 'Auto sync on',
      'status.paused': 'Auto sync paused',
      'status.preview': 'Publishing · preview only',
      'status.syncing': 'Syncing',
      'status.error': 'Sync issue',
      'status.disconnected': 'Not connected',
      'setup.eyebrow': 'DSH · plugin sync across computers',
      'setup.title': 'Install it here.\nIt shows up there.',
      'setup.lead': 'Install this sync tool on both computers and connect them to the same private GitHub repository. After that, just install or remove plugins as usual.',
      'setup.step1.title': 'Connect once',
      'setup.step1.desc': 'Enter a repository and token here, then connect the other computer to the same repository.',
      'setup.step2.title': 'Publish automatically',
      'setup.step2.desc': 'A newly installed or removed third-party plugin reaches the repository within seconds. Plugin settings, secrets and chats stay local.',
      'setup.step3.title': 'Open as usual',
      'setup.step3.desc': 'When DSH opens on the other computer it reconciles automatically: missing plugins are installed and deleted ones are removed.',
      'setup.private': 'Use only your own private repository. The sync file contains plugin names, versions, install sources, enabled values, plus device names, platforms, DSH versions, random device IDs and update times. Plugin settings, credentials, chats and local paths are excluded.',
      'setup.formTitle': 'Connect a private GitHub repository',
      'setup.formDesc': 'We recommend a new, empty private repository used only for this inventory.',
      'repo.label': 'Repository',
      'repo.placeholder': 'your-name/dsh-sync-courier-data',
      'repo.hint': 'Enter owner/repo, or paste a GitHub repository URL.',
      'token.label': 'GitHub token',
      'token.placeholder': 'github_pat_… or ghp_…',
      'token.hint': 'Stored only in this computer’s DSH credential store; it is never shown again.',
      'device.label': 'Name for this computer',
      'device.placeholder': 'For example: Study PC',
      'device.hint': 'Shown only in your private repository inventory and this panel.',
      'switch.sync.title': 'Publish and check automatically',
      'switch.sync.desc': 'Publish local plugin changes, pull immediately when DSH opens, and check every minute while it runs.',
      'switch.apply.title': 'Apply additions and removals automatically',
      'switch.apply.desc': 'Install new remote plugins and remove deleted ones. When off, local changes still publish, but remote changes are only previewed until you choose Sync now.',
      'setup.consent.title': 'Allow automatic removal of plugins on this computer',
      'setup.consent.body': 'I understand that with automatic apply on, deleting a plugin on another connected computer will remove the matching third-party plugin here. I will connect only my own private repository.',
      'setup.previewMode': 'Preview only: connecting will not install or remove plugins automatically. Local changes still publish to the repository; remote differences wait for you to choose Sync now.',
      'setup.needConsent': 'Confirm automatic removal, or turn off Apply additions and removals automatically.',
      'setup.connect': 'Connect and start syncing',
      'setup.connecting': 'Checking GitHub access…',
      'setup.needRepo': 'Enter a repository, for example owner/repo.',
      'setup.needToken': 'Enter a GitHub token.',
      'setup.needName': 'Enter a name for this computer.',
      'setup.guideTitle': 'Before you connect, prepare two things',
      'setup.repoLink': 'Create a private repository on GitHub',
      'setup.repoDesc': 'Choose Private visibility. No README is needed; the name is up to you.',
      'setup.tokenLink': 'Create a fine-grained PAT',
      'setup.tokenDesc': 'Grant access to this repository only, then set Repository permissions → Contents to Read and write. A classic PAT with the repo scope also works.',
      'setup.tokenExpiry': 'Tokens expire. If the panel later reports that the token is invalid or expired, disconnect and reconnect with a new token. The remote inventory and local plugins are kept.',
      'setup.overwriteHint': 'The sync file is named dsh-sync-courier.json. An existing file with that name in an unrecognized format is never read as state or overwritten.',
      'setup.tokenNote': 'Do not paste a token into chat. It is submitted only to this local DSH instance, which talks to GitHub directly.',
      'conn.eyebrow': 'Connected private repository',
      'conn.account': 'GitHub account {account}',
      'conn.lastSync': 'Last successful sync: {time}',
      'conn.never': 'not yet',
      'conn.syncNow': 'Sync now',
      'conn.syncing': 'Syncing…',
      'conn.disconnect': 'Disconnect',
      'conn.confirmTitle': 'Disconnect this sync repository?',
      'conn.confirm': 'Yes, disconnect',
      'conn.cancel': 'Cancel',
      'conn.disconnectHint': 'Local plugins stay as they are, but nothing is published or pulled automatically.',
      'conn.privacy': 'The sync file contains only third-party plugin names, versions, install sources, enabled values, plus device names, platforms, DSH versions, random device IDs and update times. The token stays on this computer and is never written to the repository.',
      'progress.checking': 'Checking the repository and local plugins…',
      'progress.pushing': 'Publishing local changes…',
      'progress.pulling': 'Reading the remote inventory…',
      'progress.installing': 'Installing {current}/{total}: {name}',
      'progress.removing': 'Removing {current}/{total}: {name}',
      'banner.pausedTitle': 'Automatic sync is paused',
      'banner.pausedBody': 'Changes here and remotely are not exchanged automatically. Choose Sync now to reconcile once.',
      'banner.lastError': 'Last error: {message}',
      'banner.errorTitle': 'The last sync did not complete',
      'banner.errorRetry': 'Automatic sync keeps retrying; you can also choose Sync now for an immediate retry.',
      'banner.tokenExpired': 'The token may have expired. Disconnect, create a new token, and connect again.',
      'banner.previewTitle': 'Automatic apply is off',
      'banner.previewBody': 'Local plugin changes still publish to the private repository. Remote additions and removals are only shown in the sync plan and are not applied here. Choose Sync now to apply them.',
      'banner.waitingTitle': 'Waiting for the first sync',
      'banner.waitingBody': 'The startup sync is about to begin.',
      'stats.local': 'Syncable plugins here',
      'stats.remote': 'Remote inventory',
      'stats.pending': 'Pending changes',
      'stats.devices': 'Recorded computers',
      'plan.title': 'Sync plan',
      'plan.subtitle.autoOn': 'Additions are installed and plugins deleted remotely are removed.',
      'plan.subtitle.autoOff': 'Automatic apply is off, so this is a preview. Choose Sync now to apply it.',
      'plan.loading': 'The first sync has not finished yet. Differences between both sides will appear here.',
      'plan.waitingApply': 'The inventory is current; local differences are about to be reconciled.',
      'plan.clean': 'This computer matches the remote plugin set.',
      'plan.toInstall': 'To install',
      'plan.toRemove': 'To remove',
      'plan.versionDiff': 'Different version',
      'plan.updateHint': 'Different versions never overwrite an already installed plugin automatically.',
      'plan.chip.install': 'Install',
      'plan.chip.remove': 'Remove',
      'plan.chip.update': 'Version differs',
      'plan.removeMeta': 'Deleted remotely; will be removed from this computer',
      'plan.remoteMeta': '{plugins} plugins remotely · inventory revision r{revision}',
      'local.title': 'Syncable plugins here',
      'local.subtitle': 'Third-party plugins only. Official components, locally linked plugins and this sync tool itself are excluded.',
      'local.empty': 'No syncable third-party plugins on this computer yet.',
      'local.skipped': 'Skipped: {local} local-linked, {official} official/bundled, {unsupported} unsupported.',
      'local.disabled': 'Disabled',
      'local.readError': 'Could not read the local plugin inventory: {message}',
      'kinds.registry': 'npm registry',
      'kinds.git': 'Git repository',
      'kinds.url': 'Tarball',
      'prefs.title': 'Automatic sync',
      'prefs.subtitle': 'Publish after plugin changes, reconcile immediately when DSH opens, and check every minute while it runs.',
      'prefs.autoSync.title': 'Publish and check automatically',
      'prefs.autoSync.desc': 'When off, nothing is uploaded or pulled automatically. Manual sync still works.',
      'prefs.autoInstall.title': 'Apply additions and removals automatically',
      'prefs.autoInstall.desc': 'Installs new remote plugins and removes deleted ones. When off, local changes still publish, but remote changes wait for manual Sync now.',
      'prefs.confirmTitle': 'Enable and remove automatically?',
      'prefs.confirmBody': 'Once enabled, these plugins will be removed automatically from this computer on the next sync to match the remote inventory: {names}. Continue only if they should be deleted.',
      'prefs.confirm': 'Enable and remove',
      'prefs.cancel': 'Cancel',
      'devices.title': 'Recorded computers',
      'devices.subtitle': 'Computers sharing this repository appear here.',
      'devices.empty': 'Computer records appear after the first sync.',
      'devices.this': 'This computer',
      'devices.last': 'Last published: {time}',
      'history.title': 'Recent activity',
      'history.clear': 'Clear activity',
      'history.empty': 'No sync activity yet.',
      'history.kind.connect': 'Connect',
      'history.kind.disconnect': 'Disconnect',
      'history.kind.push': 'Publish',
      'history.kind.install': 'Install',
      'history.kind.remove': 'Remove',
      'history.kind.error': 'Error',
      'history.connected': 'Connected {repo} (GitHub account {account})',
      'history.disconnected': 'Disconnected the sync repository; local plugins are unchanged.',
      'history.push': 'Published changes: {added} added, {updated} updated, {removed} removed',
      'history.installed': 'Installed {installed} plugin(s)',
      'history.installPartial': 'Installed {installed}; {failed} failed to install',
      'history.installFailed': '{failed} plugin(s) failed to install',
      'history.removed': 'Removed {removed} plugin(s)',
      'history.removePartial': 'Removed {removed}; {failed} failed to remove',
      'history.removeFailed': '{failed} plugin(s) failed to remove',
      'history.reinstallHint': 'Removed by mistake? Reinstall the plugin on this computer to undo the deletion and sync it again.',
      'toast.connected': 'Connected. Starting the first sync…',
      'toast.disconnected': 'Disconnected',
      'toast.syncStarted': 'Sync started',
      'toast.historyCleared': 'Activity cleared',
      'toast.failed': 'Action failed',
      'error.invalid-repo': 'Invalid repository. Use owner/repo.',
      'error.invalid-token': 'Enter a valid GitHub token.',
      'error.consent-required': 'Confirm automatic removal, or turn off Apply additions and removals automatically.',
      'error.github-unauthorized': 'The GitHub token is invalid or expired. Disconnect and reconnect with a new token.',
      'error.github-not-found': 'Repository not found or no access. Check the repository and token permissions.',
      'error.github-forbidden': 'GitHub denied access. Give the token Contents read/write permission for this repository.',
      'error.github-rate-limit': 'GitHub API rate limit reached. Try again later.',
      'error.github-timeout': 'GitHub request timed out. Check the network and retry.',
      'error.github-network': 'Could not reach GitHub. Check the network and retry.',
      'error.github-conflict': 'A GitHub write conflicted. Automatic sync will retry.',
      'error.github-response': 'GitHub returned an unrecognized response. Try again later.',
      'error.github-file-invalid': 'The sync path in the repository is not a regular file or has an unexpected format, so it was not read.',
      'error.remote-invalid': 'The remote sync file is invalid or contains an unsafe install source. It was not changed.',
      'error.remote-too-large': 'The remote sync file exceeds the size limit and was not read.',
      'error.apply-failed': 'Some plugin changes failed. Check Recent activity and retry.',
      'error.install-failed': 'Some plugins failed to install. Check Recent activity and retry.',
      'error.not-connected': 'Connect a sync repository first.',
      'error.busy': 'A sync is running. Try again in a moment.',
      'error.no-plugin-manager': 'The plugin manager is unavailable, so plugins cannot be changed.',
      'error.invalid-setting': 'Invalid setting value.',
      'error.invalid-device-name': 'Invalid computer name.',
      'error.bad-json': 'The request format is invalid.',
      'error.body-too-large': 'The request is too large.',
      'error.unknown-action': 'Unknown action.',
      'error.local-request': 'Could not reach the local sync service. Refresh and retry.',
      'error.sync-failed': 'Sync failed. Try again later.',
    };

    const CSS = `
.dsc-page { position: relative; flex: 1 1 0%; align-self: stretch; display: flex; flex-direction: column; width: 100%; height: 100%; min-width: 0; min-height: 0; box-sizing: border-box; overflow: hidden; container-type: inline-size; container-name: dsc; background: var(--dsw-alias-bg-base, #fff); color: var(--dsw-alias-label-primary, #111); }
.dsc-scroll { flex: 1 1 0%; width: 100%; min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; }
.dsc-page button, .dsc-page input, .dsc-page select { font-family: inherit; }
.dsc-inner { max-width: 1080px; margin: 0 auto; padding: calc(24px + var(--dsh-frame-top-clearance, 0px)) 32px 72px; display: flex; flex-direction: column; gap: 18px; }
.dsc-head { display: flex; align-items: flex-start; gap: 12px; }
.dsc-head-main { flex: 1; min-width: 0; }
.dsc-title { margin: 0; font-size: 26px; line-height: 1.25; font-weight: 650; letter-spacing: -0.02em; }
.dsc-subtitle { margin: 7px 0 0; font-size: 13px; line-height: 1.65; color: var(--dsw-alias-label-secondary, #666); max-width: 72ch; }
.dsc-head-actions { display: flex; align-items: center; gap: 8px; padding-top: 3px; flex: none; }
.dsc-btn.dsc-back { border: 0; background: transparent; color: var(--dsw-alias-label-secondary, #666); padding: 7px 9px; margin: -4px 0 0 -7px; border-radius: 8px; gap: 3px; font-size: 12.5px; line-height: 1; -webkit-app-region: no-drag; }
.dsc-btn.dsc-back:hover:not(:disabled) { color: var(--dsw-alias-label-primary, #111); background: var(--dsw-alias-bg-layer-2, #f3f4f6); border-color: transparent; }
.dsc-status { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; line-height: 1; padding: 7px 10px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1, #e5e5e5); color: var(--dsw-alias-label-secondary, #666); background: var(--dsw-alias-bg-layer-1, #fafafa); white-space: nowrap; }
.dsc-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary, #aaa); flex: none; }
.dsc-dot.ok { background: var(--dsw-alias-state-success-primary, #16a34a); }
.dsc-dot.warn { background: var(--dsw-alias-state-warn-primary, #d97706); }
.dsc-dot.bad { background: var(--dsw-alias-state-error-primary, #dc2626); }
.dsc-btn { appearance: none; border: 1px solid var(--dsw-alias-border-l1, #ddd); background: var(--dsw-alias-bg-base, #fff); color: var(--dsw-alias-label-primary, #111); font-size: 12.5px; line-height: 1; padding: 9px 12px; border-radius: 9px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; white-space: nowrap; transition: border-color 120ms ease, background 120ms ease, opacity 120ms ease; }
.dsc-btn:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2, #bbb); }
.dsc-btn:focus-visible, .dsc-back:focus-visible, .dsc-switch:focus-visible, .dsc-link:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4f7cff); outline-offset: 2px; }
.dsc-btn:disabled { opacity: 0.52; cursor: not-allowed; }
.dsc-btn.primary { background: var(--dsw-alias-brand-primary, #4f6ef7); border-color: var(--dsw-alias-brand-primary, #4f6ef7); color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-base, #fff)); font-weight: 600; }
.dsc-btn.primary:hover:not(:disabled) { filter: brightness(1.055); }
.dsc-btn.ghost { border-color: transparent; background: transparent; color: var(--dsw-alias-label-secondary, #666); }
.dsc-btn.ghost:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2, #f3f4f6); border-color: var(--dsw-alias-border-l1, #e5e5e5); color: var(--dsw-alias-label-primary, #111); }
.dsc-btn.danger { color: var(--dsw-alias-state-error-primary, #dc2626); }
.dsc-btn.dangerSolid { color: var(--dsw-alias-label-primary-foreground, #fff); background: var(--dsw-alias-state-error-primary, #dc2626); border-color: var(--dsw-alias-state-error-primary, #dc2626); font-weight: 600; }
.dsc-btn.full { width: 100%; padding: 11px 14px; font-size: 13px; border-radius: 10px; }
.dsc-card { border: 1px solid var(--dsw-alias-border-l1, #e8e8e8); border-radius: 16px; background: var(--dsw-alias-bg-layer-1, #fff); padding: 18px 20px; display: flex; flex-direction: column; gap: 13px; min-width: 0; }
.dsc-card-head { display: flex; align-items: flex-start; gap: 12px; }
.dsc-card-head-main { flex: 1; min-width: 0; }
.dsc-card-title { margin: 0; font-size: 14.5px; line-height: 1.4; font-weight: 650; }
.dsc-card-desc { margin: 4px 0 0; font-size: 12.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary, #666); }
.dsc-card-actions { flex: none; display: flex; align-items: center; gap: 6px; }
.dsc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; align-items: start; }
.dsc-setup-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.04fr); gap: 28px; align-items: start; }
.dsc-hero { padding: 12px 4px 0; display: flex; flex-direction: column; gap: 17px; }
.dsc-hero-mark { width: 54px; height: 54px; border-radius: 16px; display: flex; align-items: center; justify-content: center; color: var(--dsw-alias-brand-primary, #4f6ef7); background: var(--dsw-alias-bg-layer-2, #f3f4f6); border: 1px solid var(--dsw-alias-border-l1, #e8e8e8); }
.dsc-eyebrow { font-size: 11.5px; font-weight: 650; letter-spacing: 0.085em; text-transform: uppercase; color: var(--dsw-alias-brand-primary, #4f6ef7); }
.dsc-hero-title { margin: 5px 0 0; font-size: 29px; line-height: 1.32; letter-spacing: -0.025em; font-weight: 680; white-space: pre-line; }
.dsc-hero-lead { margin: 0; font-size: 13.5px; line-height: 1.75; color: var(--dsw-alias-label-secondary, #666); max-width: 52ch; }
.dsc-flow { display: flex; flex-direction: column; gap: 14px; margin-top: 6px; }
.dsc-flow-step { display: flex; gap: 12px; align-items: flex-start; }
.dsc-flow-num { width: 26px; height: 26px; flex: none; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 650; color: var(--dsw-alias-brand-primary, #4f6ef7); background: var(--dsw-alias-bg-layer-2, #f3f4f6); border: 1px solid var(--dsw-alias-border-l1, #e8e8e8); }
.dsc-flow-title { font-size: 13.5px; font-weight: 620; line-height: 1.4; }
.dsc-flow-desc { margin-top: 3px; font-size: 12.5px; line-height: 1.65; color: var(--dsw-alias-label-secondary, #666); max-width: 48ch; }
.dsc-note { display: flex; gap: 8px; align-items: flex-start; font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary, #666); padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1, #e8e8e8); border-radius: 10px; background: var(--dsw-alias-bg-layer-2, #f8f8fa); }
.dsc-note svg { flex: none; margin-top: 2px; color: var(--dsw-alias-label-secondary, #777); }
.dsc-form-card { padding: 22px 22px 20px; gap: 15px; }
.dsc-form { display: flex; flex-direction: column; gap: 13px; }
.dsc-field { display: flex; flex-direction: column; gap: 6px; }
.dsc-label { font-size: 12.5px; font-weight: 600; color: var(--dsw-alias-label-primary, #222); }
.dsc-input { appearance: none; width: 100%; box-sizing: border-box; font-size: 13px; line-height: 1.4; padding: 10px 11px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l1, #ddd); background: var(--dsw-alias-bg-base, #fff); color: var(--dsw-alias-label-primary, #111); }
.dsc-input::placeholder { color: var(--dsw-alias-label-secondary, #999); opacity: 0.72; }
.dsc-input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4f7cff); outline-offset: 1px; border-color: transparent; }
.dsc-input.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px; }
.dsc-hint { margin: 0; font-size: 11.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary, #777); }
.dsc-switches { display: flex; flex-direction: column; gap: 0; border: 1px solid var(--dsw-alias-border-l1, #e8e8e8); border-radius: 11px; overflow: hidden; background: var(--dsw-alias-bg-base, #fff); }
.dsc-switch-row { display: flex; align-items: flex-start; gap: 12px; padding: 11px 12px; }
.dsc-switch-row + .dsc-switch-row { border-top: 1px solid var(--dsw-alias-border-l1, #eee); }
.dsc-switch-copy { flex: 1; min-width: 0; cursor: pointer; }
.dsc-switch-title { font-size: 12.5px; font-weight: 600; line-height: 1.45; }
.dsc-switch-desc { margin-top: 2px; font-size: 11.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary, #777); }
.dsc-consent { display: flex; align-items: flex-start; gap: 9px; padding: 11px 12px; border: 1px solid var(--dsw-alias-state-warn-primary, #d97706); border-radius: 10px; background: var(--dsw-alias-bg-layer-2, #f8f8fa); cursor: pointer; }
.dsc-consent input { flex: none; width: 16px; height: 16px; margin: 2px 0 0; accent-color: var(--dsw-alias-state-warn-primary, #d97706); cursor: pointer; }
.dsc-consent-copy { min-width: 0; }
.dsc-consent-title { display: block; font-size: 12.5px; font-weight: 630; line-height: 1.5; }
.dsc-consent-body { display: block; margin-top: 2px; font-size: 11.5px; line-height: 1.65; color: var(--dsw-alias-label-secondary, #666); }
.dsc-switch { appearance: none; flex: none; width: 36px; height: 21px; padding: 2px; margin-top: 1px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l2, #bbb); background: var(--dsw-alias-bg-layer-2, #e5e5e5); cursor: pointer; transition: background 140ms ease, border-color 140ms ease; }
.dsc-switch[aria-checked="true"] { background: var(--dsw-alias-brand-primary, #4f6ef7); border-color: var(--dsw-alias-brand-primary, #4f6ef7); }
.dsc-switch-knob { display: block; width: 15px; height: 15px; border-radius: 50%; background: var(--dsw-alias-bg-base, #fff); box-shadow: 0 1px 2px rgba(0,0,0,0.18); transition: transform 140ms ease; }
.dsc-switch[aria-checked="true"] .dsc-switch-knob { transform: translateX(15px); }
.dsc-switch:disabled { opacity: 0.55; cursor: not-allowed; }
.dsc-guide { border-top: 1px solid var(--dsw-alias-border-l1, #eee); padding-top: 14px; display: flex; flex-direction: column; gap: 9px; }
.dsc-guide-title { font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-primary, #333); }
.dsc-guide-item { display: flex; gap: 8px; font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary, #666); }
.dsc-guide-bullet { flex: none; width: 17px; height: 17px; margin-top: 2px; border-radius: 50%; background: var(--dsw-alias-bg-layer-2, #f3f4f6); color: var(--dsw-alias-label-secondary, #666); display: inline-flex; align-items: center; justify-content: center; font-size: 10.5px; font-weight: 650; }
.dsc-link { color: var(--dsw-alias-brand-primary, #4f6ef7); text-decoration: none; font-weight: 600; }
.dsc-link:hover { text-decoration: underline; }
.dsc-guide p { margin: 2px 0 0; }
.dsc-error { border: 1px solid var(--dsw-alias-state-error-primary, #dc2626); border-radius: 10px; padding: 10px 12px; font-size: 12.5px; line-height: 1.6; color: var(--dsw-alias-state-error-primary, #b91c1c); background: var(--dsw-alias-bg-base, #fff); overflow-wrap: anywhere; }
.dsc-conn-card { padding: 20px 20px 18px; gap: 16px; }
.dsc-conn-main { display: flex; align-items: flex-start; gap: 13px; }
.dsc-repo-icon { width: 42px; height: 42px; flex: none; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1, #e8e8e8); background: var(--dsw-alias-bg-layer-2, #f5f6f8); display: flex; align-items: center; justify-content: center; color: var(--dsw-alias-label-secondary, #555); }
.dsc-conn-info { flex: 1; min-width: 0; }
.dsc-conn-eyebrow { font-size: 11px; font-weight: 600; letter-spacing: 0.065em; text-transform: uppercase; color: var(--dsw-alias-label-secondary, #777); }
.dsc-repo-title { margin-top: 3px; display: flex; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 16px; font-weight: 650; line-height: 1.4; overflow-wrap: anywhere; }
.dsc-repo-meta { margin-top: 4px; display: flex; align-items: center; flex-wrap: wrap; gap: 4px 12px; color: var(--dsw-alias-label-secondary, #777); font-size: 12px; line-height: 1.6; }
.dsc-conn-actions { display: flex; align-items: center; gap: 7px; flex: none; padding-top: 1px; }
.dsc-chip { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; line-height: 1.25; padding: 3px 7px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1, #e5e5e5); color: var(--dsw-alias-label-secondary, #666); background: var(--dsw-alias-bg-base, transparent); white-space: nowrap; vertical-align: middle; }
.dsc-chip.brand { color: var(--dsw-alias-brand-primary, #4f6ef7); border-color: var(--dsw-alias-brand-primary, #4f6ef7); }
.dsc-chip.good { color: var(--dsw-alias-state-success-primary, #15803d); border-color: var(--dsw-alias-state-success-primary, #16a34a); }
.dsc-chip.warn { color: var(--dsw-alias-state-warn-primary, #b45309); border-color: var(--dsw-alias-state-warn-primary, #d97706); }
.dsc-chip.bad { color: var(--dsw-alias-state-error-primary, #dc2626); border-color: var(--dsw-alias-state-error-primary, #dc2626); }
.dsc-divider { height: 1px; background: var(--dsw-alias-border-l1, #eee); margin: 0 -20px; }
.dsc-conn-footer { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 16px; font-size: 12px; color: var(--dsw-alias-label-secondary, #666); line-height: 1.55; }
.dsc-conn-footer .dsc-note { padding: 0; border: 0; background: transparent; flex: 1 1 360px; font-size: 11.5px; }
.dsc-confirm { border: 1px solid var(--dsw-alias-border-l1, #e5e5e5); background: var(--dsw-alias-bg-layer-2, #f8f8fa); border-radius: 11px; padding: 12px 13px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.dsc-confirm-copy { flex: 1 1 250px; min-width: 0; }
.dsc-confirm-title { font-size: 12.5px; font-weight: 620; }
.dsc-confirm-desc { margin-top: 2px; font-size: 11.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary, #666); overflow-wrap: anywhere; }
.dsc-banner { display: flex; align-items: flex-start; gap: 11px; border: 1px solid var(--dsw-alias-border-l1, #e5e5e5); border-radius: 13px; padding: 12px 14px; background: var(--dsw-alias-bg-layer-1, #fff); }
.dsc-banner-icon { flex: none; width: 24px; height: 24px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; background: var(--dsw-alias-bg-layer-2, #f3f4f6); color: var(--dsw-alias-label-secondary, #666); }
.dsc-banner.warn .dsc-banner-icon { color: var(--dsw-alias-state-warn-primary, #d97706); }
.dsc-banner.bad .dsc-banner-icon { color: var(--dsw-alias-state-error-primary, #dc2626); }
.dsc-banner-copy { flex: 1; min-width: 0; }
.dsc-banner-title { font-size: 12.5px; font-weight: 630; line-height: 1.5; }
.dsc-banner-body { margin-top: 1px; font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary, #666); overflow-wrap: anywhere; }
.dsc-progress { border: 1px solid var(--dsw-alias-border-l1, #e5e5e5); border-radius: 13px; padding: 13px 14px; background: var(--dsw-alias-bg-layer-1, #fff); display: flex; flex-direction: column; gap: 9px; }
.dsc-progress-line { display: flex; align-items: center; gap: 9px; font-size: 12.5px; font-weight: 550; }
.dsc-progress-name { color: var(--dsw-alias-label-secondary, #666); font-weight: 400; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsc-progress-track { height: 4px; border-radius: 99px; background: var(--dsw-alias-bg-layer-2, #eee); overflow: hidden; position: relative; }
.dsc-progress-fill { height: 100%; border-radius: inherit; background: var(--dsw-alias-brand-primary, #4f6ef7); transition: width 220ms ease; }
.dsc-progress-track.indeterminate .dsc-progress-fill { position: absolute; width: 34%; animation: dsc-slide 1.25s ease-in-out infinite; }
@keyframes dsc-slide { 0% { left: -35%; } 100% { left: 101%; } }
@keyframes dsc-rotate { to { transform: rotate(360deg); } }
.dsc-spin { animation: dsc-rotate 0.9s linear infinite; }
.dsc-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.dsc-stat { border: 1px solid var(--dsw-alias-border-l1, #e8e8e8); border-radius: 13px; padding: 12px 14px; background: var(--dsw-alias-bg-layer-1, #fff); min-width: 0; }
.dsc-stat-label { font-size: 11.5px; line-height: 1.45; color: var(--dsw-alias-label-secondary, #777); }
.dsc-stat-value { margin-top: 3px; font-size: 22px; line-height: 1.25; font-weight: 650; font-variant-numeric: tabular-nums; letter-spacing: -0.01em; }
.dsc-list { display: flex; flex-direction: column; }
.dsc-row { display: flex; align-items: center; gap: 9px; padding: 8px 1px; min-width: 0; border-bottom: 1px solid var(--dsw-alias-border-l1, #f0f0f0); font-size: 12.5px; line-height: 1.45; }
.dsc-row:last-child { border-bottom: none; padding-bottom: 2px; }
.dsc-row:first-child { padding-top: 3px; }
.dsc-row-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.dsc-row-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 550; }
.dsc-row-meta { font-size: 11.5px; color: var(--dsw-alias-label-secondary, #777); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsc-row-side { flex: none; display: inline-flex; align-items: center; gap: 6px; color: var(--dsw-alias-label-secondary, #777); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.dsc-plan-group { display: flex; flex-direction: column; gap: 5px; }
.dsc-plan-group + .dsc-plan-group { margin-top: 4px; }
.dsc-plan-heading { display: flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 620; color: var(--dsw-alias-label-secondary, #666); padding-top: 1px; }
.dsc-plan-heading .dsc-count { font-weight: 500; color: var(--dsw-alias-label-secondary, #888); }
.dsc-empty { border: 1px dashed var(--dsw-alias-border-l1, #ddd); border-radius: 11px; padding: 17px 14px; text-align: center; font-size: 12.5px; line-height: 1.65; color: var(--dsw-alias-label-secondary, #777); }
.dsc-clean { display: flex; flex-direction: column; align-items: center; gap: 7px; padding: 19px 14px; text-align: center; border: 1px solid var(--dsw-alias-border-l1, #e8e8e8); border-radius: 12px; background: var(--dsw-alias-bg-base, #fff); font-size: 12.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary, #666); }
.dsc-clean-mark { width: 32px; height: 32px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; color: var(--dsw-alias-state-success-primary, #16a34a); background: var(--dsw-alias-bg-layer-2, #f5f6f8); }
.dsc-card-foot { font-size: 11.5px; line-height: 1.65; color: var(--dsw-alias-label-secondary, #777); margin: 1px 0 0; }
.dsc-prefs .dsc-card-desc { max-width: 56ch; }
.dsc-prefs-list { display: flex; flex-direction: column; }
.dsc-pref-row { gap: 14px; padding: 11px 0; }
.dsc-pref-row:last-child { padding-bottom: 2px; }
.dsc-pref-row:first-child { padding-top: 1px; }
.dsc-device-row { display: flex; align-items: flex-start; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--dsw-alias-border-l1, #f0f0f0); }
.dsc-device-row:last-child { border-bottom: none; padding-bottom: 2px; }
.dsc-device-icon { flex: none; width: 26px; height: 26px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; color: var(--dsw-alias-label-secondary, #666); background: var(--dsw-alias-bg-layer-2, #f4f5f7); margin-top: 1px; }
.dsc-device-row.current .dsc-device-icon { color: var(--dsw-alias-brand-primary, #4f6ef7); }
.dsc-device-main { flex: 1; min-width: 0; }
.dsc-device-name { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 12.5px; line-height: 1.5; font-weight: 580; overflow-wrap: anywhere; }
.dsc-device-meta { margin-top: 2px; font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary, #777); }
.dsc-history { display: flex; flex-direction: column; }
.dsc-history-row { display: flex; align-items: flex-start; gap: 9px; padding: 8px 0; border-bottom: 1px solid var(--dsw-alias-border-l1, #f0f0f0); font-size: 12px; line-height: 1.55; }
.dsc-history-row:last-child { border-bottom: none; padding-bottom: 2px; }
.dsc-history-time { width: 92px; flex: none; color: var(--dsw-alias-label-secondary, #888); font-size: 11.5px; font-variant-numeric: tabular-nums; padding-top: 1px; }
.dsc-history-copy { flex: 1; min-width: 0; }
.dsc-history-detail { margin-top: 2px; font-size: 11.5px; color: var(--dsw-alias-label-secondary, #777); overflow-wrap: anywhere; }
.dsc-history-detail.bad { color: var(--dsw-alias-state-error-primary, #b91c1c); }
.dsc-history-row.fail .dsc-row-name { color: var(--dsw-alias-state-error-primary, #b91c1c); }
.dsc-loading { display: flex; align-items: center; justify-content: center; gap: 9px; padding: 64px 16px; color: var(--dsw-alias-label-secondary, #666); font-size: 13px; }
.dsc-toasts { position: absolute; bottom: 22px; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 8px; z-index: 65; width: max-content; max-width: calc(100% - 32px); pointer-events: none; }
.dsc-toast { pointer-events: auto; font-size: 12.5px; line-height: 1.45; padding: 9px 14px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1, #ddd); background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1, #fff)); box-shadow: 0 8px 24px rgba(0,0,0,0.12); color: var(--dsw-alias-label-primary, #111); max-width: min(520px, calc(100% - 32px)); overflow-wrap: anywhere; }
.dsc-toast.error { border-color: var(--dsw-alias-state-error-primary, #dc2626); color: var(--dsw-alias-state-error-primary, #b91c1c); }
.dsc-toast.success { border-color: var(--dsw-alias-state-success-primary, #16a34a); }
@container dsc (max-width: 900px) { .dsc-setup-grid { grid-template-columns: 1fr; gap: 22px; } .dsc-hero { padding-top: 2px; } .dsc-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } .dsc-conn-actions { flex-wrap: wrap; justify-content: flex-end; max-width: 190px; } }
@container dsc (max-width: 760px) { .dsc-grid { grid-template-columns: 1fr; } .dsc-inner { padding: calc(18px + var(--dsh-frame-top-clearance, 0px)) 16px 56px; } .dsc-head { flex-wrap: wrap; } .dsc-head-actions { padding-top: 0; margin-left: auto; } .dsc-conn-main { flex-wrap: wrap; } .dsc-conn-actions { margin-left: 55px; max-width: none; justify-content: flex-start; } .dsc-history-time { width: 78px; } }
@container dsc (max-width: 480px) { .dsc-stats { grid-template-columns: 1fr 1fr; gap: 9px; } .dsc-stat { padding: 11px 12px; } .dsc-hero-title { font-size: 26px; } .dsc-head-actions { width: 100%; justify-content: flex-start; } .dsc-conn-actions { margin-left: 0; } }
@media (prefers-reduced-motion: reduce) { .dsc-spin, .dsc-progress-track.indeterminate .dsc-progress-fill { animation: none; } .dsc-progress-track.indeterminate .dsc-progress-fill { left: 0; width: 100%; opacity: 0.45; } .dsc-switch-knob, .dsc-switch { transition: none; } }
`;

    function GlyphCourier({ size = 20 }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 36 36', fill: 'none', 'aria-hidden': 'true' },
        h('rect', { x: 4, y: 5, width: 12, height: 9.5, rx: 2.7, stroke: 'currentColor', strokeWidth: 2.2 }),
        h('rect', { x: 20, y: 21.5, width: 12, height: 9.5, rx: 2.7, stroke: 'currentColor', strokeWidth: 2.2 }),
        h('path', { d: 'M9 16.5c1.2 5.6 7.4 8.1 11.2 7.7', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' }),
        h('path', { d: 'm17.6 21.6 3.1 2.5-2.6 2.7', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('circle', { cx: 10, cy: 9.7, r: 1.25, fill: 'currentColor' }),
        h('circle', { cx: 26, cy: 26.2, r: 1.25, fill: 'currentColor' }),
      );
    }

    function GlyphBack({ size = 15 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.1, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' }, h('path', { d: 'M15 5l-7 7 7 7' }));
    }

    function GlyphRefresh({ size = 14 }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M20 11a8 8 0 0 0-14.7-3.2L4 9.5' }),
        h('path', { d: 'M4 4.5v5h5' }),
        h('path', { d: 'M4 13a8 8 0 0 0 14.7 3.2L20 14.5' }),
        h('path', { d: 'M20 19.5v-5h-5' }),
      );
    }

    function GlyphRepo({ size = 20 }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M5 4.8h11.2a2 2 0 0 1 2 2v12.4H6.8a2 2 0 0 1-2-2V5a.2.2 0 0 1 .2-.2Z' }),
        h('path', { d: 'M7.6 4.8v10.2h10.6' }),
        h('path', { d: 'M8.4 19.2a2 2 0 0 1 2-2h7.8' }),
      );
    }

    function GlyphShield({ size = 14 }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M12 3.5 19 6v5.3c0 4.4-2.8 7.7-7 9.2-4.2-1.5-7-4.8-7-9.2V6l7-2.5Z' }),
        h('path', { d: 'm9 12 2.1 2.1L15.2 10' }),
      );
    }

    function GlyphCheck({ size = 17 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' }, h('path', { d: 'm5 12.5 4.6 4.4L19 7' }));
    }

    function GlyphAlert({ size = 15 }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M12 4 21 19.2H3L12 4Z' }),
        h('path', { d: 'M12 9.5v4.4' }),
        h('circle', { cx: 12, cy: 16.6, r: 0.7, fill: 'currentColor', stroke: 'none' }),
      );
    }

    function GlyphPause({ size = 15 }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.1, strokeLinecap: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M9 5v14M15 5v14' }),
      );
    }

    function GlyphDevice({ size = 14 }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('rect', { x: 4, y: 5, width: 16, height: 11, rx: 2 }),
        h('path', { d: 'M9 19h6M12 16v3' }),
      );
    }

    function Spinner({ size = 14 }) {
      return h(
        'svg',
        { className: 'dsc-spin', width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
        h('circle', { cx: 12, cy: 12, r: 8, stroke: 'currentColor', strokeWidth: 2.3, opacity: 0.25 }),
        h('path', { d: 'M12 4a8 8 0 0 1 8 8', stroke: 'currentColor', strokeWidth: 2.3, strokeLinecap: 'round' }),
      );
    }

    function Btn({ children, onClick, kind = '', disabled = false, title, className = '', type = 'button', ariaLabel, buttonRef }) {
      const kindClass = kind === 'dangerSolid' ? 'dangerSolid' : kind;
      return h(
        'button',
        {
          type,
          ref: buttonRef,
          className: `dsc-btn ${kindClass} ${className}`,
          onClick,
          disabled,
          title,
          ...(ariaLabel ? { 'aria-label': ariaLabel } : {}),
        },
        children,
      );
    }

    function Card({ title, desc, actions, children, className = '' }) {
      return h(
        'section',
        { className: `dsc-card ${className}` },
        title
          ? h(
              'div',
              { className: 'dsc-card-head' },
              h('div', { className: 'dsc-card-head-main' }, h('h3', { className: 'dsc-card-title' }, title), desc ? h('p', { className: 'dsc-card-desc' }, desc) : null),
              actions ? h('div', { className: 'dsc-card-actions' }, actions) : null,
            )
          : null,
        children,
      );
    }

    function Switch({ checked, onChange, disabled = false, label, id }) {
      return h(
        'button',
        {
          type: 'button',
          id,
          role: 'switch',
          className: 'dsc-switch',
          'aria-checked': checked === true,
          'aria-label': label,
          disabled,
          onClick: () => onChange(!checked),
        },
        h('span', { className: 'dsc-switch-knob' }),
      );
    }

    function SwitchRow({ title, desc, checked, onChange, disabled, label, className = '' }) {
      const id = React.useId();
      return h(
        'div',
        { className: `dsc-switch-row ${className}` },
        h('label', { className: 'dsc-switch-copy', htmlFor: id }, h('div', { className: 'dsc-switch-title' }, title), h('div', { className: 'dsc-switch-desc' }, desc)),
        h(Switch, { id, checked, onChange, disabled, label }),
      );
    }

    function Field({ label, hint, children }) {
      return h('label', { className: 'dsc-field' }, h('span', { className: 'dsc-label' }, label), children, hint ? h('span', { className: 'dsc-hint' }, hint) : null);
    }

    function formatTime(at) {
      if (typeof at !== 'number' || at <= 0) return '—';
      try {
        return new Date(at).toLocaleString(undefined, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
      } catch {
        return '—';
      }
    }

    function interpolate(text, vars) {
      if (!vars) return text;
      return String(text).replace(/\{(\w+)\}/g, (match, key) => (vars[key] === undefined || vars[key] === null ? match : String(vars[key])));
    }

    function errorMessageOf(value, fallback) {
      if (value && typeof value === 'object' && typeof value.message === 'string' && value.message !== '') return value.message;
      return fallback;
    }

    function localizedError(t, value, fallback) {
      const raw = errorMessageOf(value, typeof value === 'string' ? value : (fallback ?? ''));
      const code = value && typeof value === 'object' && typeof value.code === 'string' ? value.code : '';
      if (code !== '') {
        const key = `error.${code}`;
        const translated = t(key);
        if (typeof translated === 'string' && translated !== '' && translated !== key) return translated;
      }
      return raw || t('error.sync-failed');
    }

    function Page({ t, ctx }) {
      const [state, setState] = useState({ status: 'loading', data: undefined, error: undefined });
      const [toasts, setToasts] = useState([]);
      const [actionBusy, setActionBusy] = useState('');
      const [repoInput, setRepoInput] = useState('');
      const [tokenInput, setTokenInput] = useState('');
      const [nameInput, setNameInput] = useState('');
      const [autoSync, setAutoSync] = useState(true);
      const [autoInstall, setAutoInstall] = useState(true);
      const [acceptAutoRemove, setAcceptAutoRemove] = useState(false);
      const [formError, setFormError] = useState('');
      const [confirmDisconnect, setConfirmDisconnect] = useState(false);
      const [pendingSetting, setPendingSetting] = useState(null);
      const mounted = useRef(true);
      const toastSeq = useRef(0);
      const disconnectTriggerRef = useRef(null);
      const cancelDisconnectRef = useRef(null);

      useEffect(() => {
        mounted.current = true;
        return () => {
          mounted.current = false;
        };
      }, []);

      const pushToast = useCallback((message, tone) => {
        toastSeq.current += 1;
        const id = toastSeq.current;
        setToasts((current) => [...current, { id, message, tone }]);
        setTimeout(() => {
          if (!mounted.current) return;
          setToasts((current) => current.filter((toast) => toast.id !== id));
        }, 4600);
      }, []);

      const exitToHome = useCallback(() => {
        try {
          const resolved = ctx.layout ?? (typeof ctx.get === 'function' ? ctx.get('layout') : undefined);
          if (resolved === undefined || resolved === null || typeof resolved.selectPanel !== 'function') {
            pushToast(t('back.failed'), 'error');
            return;
          }
          resolved.selectPanel(null);
        } catch (error) {
          pushToast(error instanceof Error ? error.message : String(error), 'error');
        }
      }, [ctx, pushToast, t]);

      const cancelDisconnect = useCallback(() => {
        setConfirmDisconnect(false);
        setTimeout(() => {
          if (mounted.current) disconnectTriggerRef.current?.focus();
        }, 0);
      }, []);

      useEffect(() => {
        if (confirmDisconnect) cancelDisconnectRef.current?.focus();
      }, [confirmDisconnect]);

      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key !== 'Escape' || event.defaultPrevented) return;
          if (confirmDisconnect) {
            event.preventDefault();
            cancelDisconnect();
            return;
          }
          const target = event.target;
          const tag = target !== null && target !== undefined && typeof target.tagName === 'string' ? target.tagName.toLowerCase() : '';
          if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable === true) return;
          exitToHome();
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => document.removeEventListener('keydown', onKeyDown, true);
      }, [exitToHome, confirmDisconnect, cancelDisconnect]);

      const load = useCallback(async (markLoading) => {
        if (markLoading) setState((current) => (current.data === undefined ? { ...current, status: 'loading' } : current));
        try {
          const response = await fetch(`${API}/state`, { credentials: 'same-origin', cache: 'no-store' });
          const value = await response.json().catch(() => undefined);
          if (!mounted.current) return;
          if (!response.ok || value?.ok !== true) {
            setState((current) => ({ status: 'error', data: current.data, error: value?.error ?? { message: `HTTP ${response.status}` } }));
            return;
          }
          setState({ status: 'ready', data: value, error: undefined });
        } catch (error) {
          if (!mounted.current) return;
          setState((current) => ({ status: 'error', data: current.data, error: { message: errorMessageOf(error, 'Network error') } }));
        }
      }, []);

      useEffect(() => {
        void load(true);
      }, [load]);

      // Poll faster while a sync is running so the progress and results are live.
      const isBusy = state.data?.busy === true;
      useEffect(() => {
        const timer = setInterval(() => {
          if (document.visibilityState === 'visible') void load(false);
        }, isBusy ? 900 : 8000);
        return () => clearInterval(timer);
      }, [isBusy, load]);

      useEffect(() => {
        if (state.data?.device?.name && nameInput === '') setNameInput(state.data.device.name);
      }, [state.data?.device?.name, nameInput]);

      const run = useCallback(
        async (action, payload, options = {}) => {
          const label = options.label ?? action;
          setActionBusy(label);
          try {
            const response = await fetch(`${API}/action`, {
              method: 'POST',
              credentials: 'same-origin',
              cache: 'no-store',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ action, ...(payload ?? {}) }),
            });
            const value = await response.json().catch(() => undefined);
            if (!response.ok || value?.ok !== true) {
              const message = errorMessageOf(value?.error, `HTTP ${response.status}`);
              return { ok: false, error: value?.error, message, displayMessage: localizedError(t, value?.error, message) };
            }
            if (value.state !== undefined && mounted.current) setState({ status: 'ready', data: value.state, error: undefined });
            return { ok: true, value };
          } catch (error) {
            return { ok: false, error, message: errorMessageOf(error, 'Network error'), displayMessage: t('error.local-request') };
          } finally {
            if (mounted.current) setActionBusy('');
          }
        },
        [t],
      );

      const submitConnect = useCallback(
        async (event) => {
          if (event?.preventDefault) event.preventDefault();
          if (repoInput.trim() === '') {
            setFormError(t('setup.needRepo'));
            return;
          }
          if (tokenInput.trim() === '') {
            setFormError(t('setup.needToken'));
            return;
          }
          if (nameInput.trim() === '') {
            setFormError(t('setup.needName'));
            return;
          }
          if (autoInstall && !acceptAutoRemove) {
            setFormError(t('setup.needConsent'));
            return;
          }
          setFormError('');
          const result = await run(
            'connect',
            {
              repo: repoInput.trim(),
              token: tokenInput.trim(),
              deviceName: nameInput.trim(),
              autoSync,
              autoInstall,
              acceptAutoRemove: acceptAutoRemove === true,
            },
            { label: 'connect' },
          );
          if (result.ok) {
            setTokenInput('');
            pushToast(t('toast.connected'), 'success');
          } else {
            setFormError(result.displayMessage ?? result.message);
          }
        },
        [acceptAutoRemove, autoInstall, autoSync, nameInput, pushToast, repoInput, run, t, tokenInput],
      );

      const data = state.data;
      const connected = data?.connection?.connected === true;
      const d = data;
      let statusKey = 'status.disconnected';
      let statusTone = 'idle';
      if (data === undefined) {
        statusKey = 'status.loading';
        statusTone = 'idle';
      } else if (d.busy) {
        statusKey = 'status.syncing';
        statusTone = 'warn';
      } else if (connected && !d.connection.autoSync) {
        statusKey = 'status.paused';
        statusTone = 'warn';
      } else if (connected && d.last?.error) {
        statusKey = 'status.error';
        statusTone = 'bad';
      } else if (connected && !d.connection.autoInstall) {
        statusKey = 'status.preview';
        statusTone = 'warn';
      } else if (connected) {
        statusKey = 'status.connected';
        statusTone = 'ok';
      }

      const historyText = useCallback(
        (entry) => {
          if (entry.kind === 'connect') return t('history.connected', { repo: entry.repo ?? '', account: entry.account ?? '' });
          if (entry.kind === 'disconnect') return t('history.disconnected');
          if (entry.kind === 'push') return t('history.push', { added: entry.added ?? 0, updated: entry.updated ?? 0, removed: entry.removed ?? 0 });
          if (entry.kind === 'install') {
            if ((entry.failed ?? 0) > 0 && (entry.installed ?? 0) > 0) return t('history.installPartial', { installed: entry.installed, failed: entry.failed });
            if ((entry.failed ?? 0) > 0) return t('history.installFailed', { failed: entry.failed });
            return t('history.installed', { installed: entry.installed ?? 0 });
          }
          if (entry.kind === 'remove') {
            if ((entry.failed ?? 0) > 0 && (entry.removed ?? 0) > 0) return t('history.removePartial', { removed: entry.removed, failed: entry.failed });
            if ((entry.failed ?? 0) > 0) return t('history.removeFailed', { failed: entry.failed });
            return t('history.removed', { removed: entry.removed ?? 0 });
          }
          if (entry.kind === 'error') return localizedError(t, entry, entry.message ?? '');
          return entry.message ?? '';
        },
        [t],
      );

      const renderSetup = () => {
        const connecting = actionBusy === 'connect';
        return h(
          'div',
          { className: 'dsc-setup-grid' },
          h(
            'section',
            { className: 'dsc-hero', 'aria-label': t('setup.eyebrow') },
            h('div', { className: 'dsc-hero-mark' }, h(GlyphCourier, { size: 30 })),
            h(
              'div',
              null,
              h('div', { className: 'dsc-eyebrow' }, t('setup.eyebrow')),
              h('h3', { className: 'dsc-hero-title' }, t('setup.title')),
              h('p', { className: 'dsc-hero-lead', style: { marginTop: '10px' } }, t('setup.lead')),
            ),
            h(
              'div',
              { className: 'dsc-flow' },
              [
                ['setup.step1', '1'],
                ['setup.step2', '2'],
                ['setup.step3', '3'],
              ].map(([key, number]) =>
                h(
                  'div',
                  { className: 'dsc-flow-step', key },
                  h('span', { className: 'dsc-flow-num' }, number),
                  h('div', null, h('div', { className: 'dsc-flow-title' }, t(`${key}.title`)), h('div', { className: 'dsc-flow-desc' }, t(`${key}.desc`))),
                ),
              ),
            ),
            h('div', { className: 'dsc-note' }, h(GlyphShield, { size: 15 }), h('span', null, t('setup.private'))),
          ),
          h(
            'section',
            { className: 'dsc-card dsc-form-card' },
            h('div', null, h('h3', { className: 'dsc-card-title' }, t('setup.formTitle')), h('p', { className: 'dsc-card-desc' }, t('setup.formDesc'))),
            h(
              'form',
              { className: 'dsc-form', onSubmit: submitConnect, noValidate: true, autoComplete: 'off' },
              h(
                Field,
                { label: t('repo.label'), hint: t('repo.hint') },
                h('input', {
                  className: 'dsc-input mono',
                  type: 'text',
                  name: 'sync-repository',
                  value: repoInput,
                  placeholder: t('repo.placeholder'),
                  spellCheck: false,
                  autoCapitalize: 'off',
                  autoCorrect: 'off',
                  autoComplete: 'off',
                  disabled: connecting,
                  onChange: (event) => setRepoInput(event.target.value),
                }),
              ),
              h(
                Field,
                { label: t('token.label'), hint: t('token.hint') },
                h('input', {
                  className: 'dsc-input mono',
                  type: 'password',
                  name: 'github-token',
                  value: tokenInput,
                  placeholder: t('token.placeholder'),
                  spellCheck: false,
                  autoCapitalize: 'off',
                  autoCorrect: 'off',
                  autoComplete: 'new-password',
                  disabled: connecting,
                  onChange: (event) => setTokenInput(event.target.value),
                }),
              ),
              h(
                Field,
                { label: t('device.label'), hint: t('device.hint') },
                h('input', {
                  className: 'dsc-input',
                  type: 'text',
                  name: 'device-name',
                  value: nameInput,
                  placeholder: t('device.placeholder'),
                  maxLength: 50,
                  autoComplete: 'off',
                  disabled: connecting,
                  onChange: (event) => setNameInput(event.target.value),
                }),
              ),
              h(
                'div',
                { className: 'dsc-switches' },
                h(SwitchRow, { title: t('switch.sync.title'), desc: t('switch.sync.desc'), checked: autoSync, onChange: setAutoSync, disabled: connecting, label: t('switch.sync.title') }),
                h(SwitchRow, {
                  title: t('switch.apply.title'),
                  desc: t('switch.apply.desc'),
                  checked: autoInstall,
                  onChange: (value) => {
                    setAutoInstall(value);
                    if (!value) setAcceptAutoRemove(false);
                    setFormError('');
                  },
                  disabled: connecting,
                  label: t('switch.apply.title'),
                }),
              ),
              autoInstall
                ? h(
                    'label',
                    { className: 'dsc-consent' },
                    h('input', {
                      type: 'checkbox',
                      name: 'accept-auto-remove',
                      checked: acceptAutoRemove,
                      disabled: connecting,
                      onChange: (event) => {
                        setAcceptAutoRemove(event.target.checked);
                        setFormError('');
                      },
                    }),
                    h(
                      'span',
                      { className: 'dsc-consent-copy' },
                      h('span', { className: 'dsc-consent-title' }, t('setup.consent.title')),
                      h('span', { className: 'dsc-consent-body' }, t('setup.consent.body')),
                    ),
                  )
                : h('div', { className: 'dsc-note' }, h(GlyphShield, { size: 15 }), h('span', null, t('setup.previewMode'))),
              formError !== '' ? h('div', { className: 'dsc-error', role: 'alert' }, formError) : null,
              h(
                Btn,
                { kind: 'primary', type: 'submit', className: 'full', disabled: connecting },
                connecting ? h(Spinner, { size: 15 }) : null,
                connecting ? t('setup.connecting') : t('setup.connect'),
              ),
            ),
            h(
              'div',
              { className: 'dsc-guide' },
              h('div', { className: 'dsc-guide-title' }, t('setup.guideTitle')),
              h(
                'div',
                { className: 'dsc-guide-item' },
                h('span', { className: 'dsc-guide-bullet' }, '1'),
                h(
                  'div',
                  null,
                  h('a', { className: 'dsc-link', href: 'https://github.com/new?name=dsh-sync-courier-data&visibility=private', target: '_blank', rel: 'noreferrer' }, `${t('setup.repoLink')} ↗`),
                  h('p', null, t('setup.repoDesc')),
                ),
              ),
              h(
                'div',
                { className: 'dsc-guide-item' },
                h('span', { className: 'dsc-guide-bullet' }, '2'),
                h(
                  'div',
                  null,
                  h('a', { className: 'dsc-link', href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noreferrer' }, `${t('setup.tokenLink')} ↗`),
                  h('p', null, t('setup.tokenDesc')),
                ),
              ),
              h('p', { className: 'dsc-hint' }, t('setup.tokenExpiry')),
              h('p', { className: 'dsc-hint' }, t('setup.overwriteHint')),
              h('p', { className: 'dsc-hint' }, t('setup.tokenNote')),
            ),
          ),
        );
      };

      const renderConnected = () => {
        const connection = d.connection;
        const last = d.last ?? {};
        const pending = d.pending ?? { install: [], remove: [], updates: [], removedElsewhere: [] };
        const local = d.local ?? { plugins: [], skipped: { local: 0, official: 0, unsupported: 0 }, skippedCount: 0 };
        const remote = d.remote ?? { loaded: false, devices: [], pluginCount: 0, revision: 0 };
        const pendingCount = (pending.install?.length ?? 0) + (pending.remove?.length ?? 0);
        const busy = d.busy === true;
        const actionLocked = actionBusy !== '';
        const syncDisabled = busy || actionLocked;

        let progressLabel = '';
        let progressKnown = false;
        let progressPercent = 0;
        const progress = d.progress;
        if (busy) {
          const phase = progress?.phase ?? 'checking';
          if (phase === 'installing') {
            progressLabel = t('progress.installing', { current: progress?.current ?? 0, total: progress?.total ?? 0, name: progress?.name ?? '' });
            progressKnown = true;
            progressPercent = progress?.total > 0 ? Math.round((Math.min(progress.current, progress.total) / progress.total) * 100) : 0;
          } else if (phase === 'removing') {
            progressLabel = t('progress.removing', { current: progress?.current ?? 0, total: progress?.total ?? 0, name: progress?.name ?? '' });
            progressKnown = true;
            progressPercent = progress?.total > 0 ? Math.round((Math.min(progress.current, progress.total) / progress.total) * 100) : 0;
          } else if (phase === 'pushing') {
            progressLabel = t('progress.pushing');
          } else if (phase === 'pulling') {
            progressLabel = t('progress.pulling');
          } else {
            progressLabel = t('progress.checking');
          }
        }

        const applySetting = async (key, value) => {
          const result = await run('settings', { [key]: value }, { label: 'settings' });
          if (!result.ok) pushToast(result.displayMessage ?? result.message ?? t('toast.failed'), 'error');
          else setPendingSetting(null);
        };

        const setSetting = async (key, value) => {
          const hasPendingRemovals = (pending.remove?.length ?? 0) > 0;
          if (value === true && hasPendingRemovals && (key === 'autoInstall' || (key === 'autoSync' && connection.autoInstall))) {
            setPendingSetting(key);
            return;
          }
          await applySetting(key, value);
        };

        const totalSkipped = local.skipped ?? { local: 0, official: 0, unsupported: 0 };
        const history = d.history ?? [];
        const lastErrorText = last.error ? localizedError(t, last.error, last.error.message) : '';
        return h(
          React.Fragment,
          null,
          h(
            'section',
            { className: 'dsc-card dsc-conn-card', 'aria-label': t('conn.eyebrow') },
            h(
              'div',
              { className: 'dsc-conn-main' },
              h('div', { className: 'dsc-repo-icon' }, h(GlyphRepo, { size: 21 })),
              h(
                'div',
                { className: 'dsc-conn-info' },
                h('div', { className: 'dsc-conn-eyebrow' }, t('conn.eyebrow')),
                h('div', { className: 'dsc-repo-title' }, h('span', null, connection.repo), connection.branch ? h('span', { className: 'dsc-chip' }, connection.branch) : null),
                h(
                  'div',
                  { className: 'dsc-repo-meta' },
                  connection.account ? h('span', null, t('conn.account', { account: connection.account })) : null,
                  h('span', null, t('conn.lastSync', { time: last.okAt ? formatTime(last.okAt) : t('conn.never') })),
                ),
              ),
              h(
                'div',
                { className: 'dsc-conn-actions' },
                h(
                  Btn,
                  {
                    kind: 'primary',
                    disabled: syncDisabled,
                    onClick: async () => {
                      const result = await run('sync-now', {}, { label: 'sync' });
                      if (!result.ok) pushToast(result.displayMessage ?? result.message ?? t('toast.failed'), 'error');
                    },
                  },
                  busy ? h(Spinner, { size: 14 }) : h(GlyphRefresh, { size: 14 }),
                  busy ? t('conn.syncing') : t('conn.syncNow'),
                ),
                confirmDisconnect
                  ? null
                  : h(Btn, { kind: 'ghost danger', disabled: syncDisabled, buttonRef: disconnectTriggerRef, onClick: () => setConfirmDisconnect(true) }, t('conn.disconnect')),
              ),
            ),
            confirmDisconnect
              ? h(
                  'div',
                  { className: 'dsc-confirm', role: 'alertdialog', 'aria-labelledby': 'dsc-disconnect-title', 'aria-describedby': 'dsc-disconnect-desc' },
                  h(
                    'div',
                    { className: 'dsc-confirm-copy' },
                    h('div', { className: 'dsc-confirm-title', id: 'dsc-disconnect-title' }, t('conn.confirmTitle')),
                    h('div', { className: 'dsc-confirm-desc', id: 'dsc-disconnect-desc' }, t('conn.disconnectHint')),
                  ),
                  h(
                    Btn,
                    {
                      kind: 'ghost',
                      disabled: actionLocked,
                      buttonRef: cancelDisconnectRef,
                      onClick: cancelDisconnect,
                    },
                    t('conn.cancel'),
                  ),
                  h(
                    Btn,
                    {
                      kind: 'dangerSolid',
                      disabled: actionLocked,
                      onClick: async () => {
                        const result = await run('disconnect', {}, { label: 'disconnect' });
                        if (result.ok) {
                          setConfirmDisconnect(false);
                          setFormError('');
                          setRepoInput('');
                          setTokenInput('');
                          setAcceptAutoRemove(false);
                          setPendingSetting(null);
                          const freshState = result.value?.state;
                          if (typeof freshState?.device?.name === 'string' && freshState.device.name !== '') setNameInput(freshState.device.name);
                          if (freshState?.connection) {
                            setAutoSync(freshState.connection.autoSync === true);
                            setAutoInstall(freshState.connection.autoInstall === true);
                          }
                          pushToast(t('toast.disconnected'), 'success');
                        } else pushToast(result.displayMessage ?? result.message ?? t('toast.failed'), 'error');
                      },
                    },
                    actionBusy === 'disconnect' ? h(Spinner, { size: 13 }) : null,
                    t('conn.confirm'),
                  ),
                )
              : null,
            h('div', { className: 'dsc-divider' }),
            h('div', { className: 'dsc-conn-footer' }, h('div', { className: 'dsc-note' }, h(GlyphShield, { size: 14 }), h('span', null, t('conn.privacy')))),
          ),

          busy
            ? h(
                'div',
                { className: 'dsc-progress', role: 'status', 'aria-live': 'polite' },
                h('div', { className: 'dsc-progress-line' }, h(Spinner, { size: 14 }), h('span', null, progressLabel)),
                h(
                  'div',
                  { className: `dsc-progress-track${progressKnown ? '' : ' indeterminate'}`, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, ...(progressKnown ? { 'aria-valuenow': progressPercent } : {}) },
                  h('div', { className: 'dsc-progress-fill', style: progressKnown ? { width: `${progressPercent}%` } : undefined }),
                ),
              )
            : null,

          !connection.autoSync
            ? h(
                'div',
                { className: 'dsc-banner warn', role: 'status' },
                h('div', { className: 'dsc-banner-icon' }, h(GlyphPause, { size: 15 })),
                h(
                  'div',
                  { className: 'dsc-banner-copy' },
                  h('div', { className: 'dsc-banner-title' }, t('banner.pausedTitle')),
                  h('div', { className: 'dsc-banner-body' }, t('banner.pausedBody')),
                  last.error ? h('div', { className: 'dsc-banner-body' }, t('banner.lastError', { message: lastErrorText })) : null,
                ),
              )
            : null,

          connection.autoSync && !busy && last.error
            ? h(
                'div',
                { className: 'dsc-banner bad', role: 'alert' },
                h('div', { className: 'dsc-banner-icon' }, h(GlyphAlert, { size: 15 })),
                h(
                  'div',
                  { className: 'dsc-banner-copy' },
                  h('div', { className: 'dsc-banner-title' }, t('banner.errorTitle')),
                  h('div', { className: 'dsc-banner-body' }, lastErrorText),
                  last.error.code === 'github-unauthorized' ? h('div', { className: 'dsc-banner-body' }, t('banner.tokenExpired')) : null,
                  h('div', { className: 'dsc-banner-body' }, t('banner.errorRetry')),
                ),
              )
            : null,

          connection.autoSync && !connection.autoInstall && !busy && !last.error
            ? h(
                'div',
                { className: 'dsc-banner warn', role: 'status' },
                h('div', { className: 'dsc-banner-icon' }, h(GlyphInfo, { size: 15 })),
                h('div', { className: 'dsc-banner-copy' }, h('div', { className: 'dsc-banner-title' }, t('banner.previewTitle')), h('div', { className: 'dsc-banner-body' }, t('banner.previewBody'))),
              )
            : null,

          connection.autoSync && connection.autoInstall && !busy && !last.error && !last.checkAt
            ? h(
                'div',
                { className: 'dsc-banner', role: 'status' },
                h('div', { className: 'dsc-banner-icon' }, h(GlyphRefresh, { size: 14 })),
                h('div', { className: 'dsc-banner-copy' }, h('div', { className: 'dsc-banner-title' }, t('banner.waitingTitle')), h('div', { className: 'dsc-banner-body' }, t('banner.waitingBody'))),
              )
            : null,

          h(
            'div',
            { className: 'dsc-stats' },
            h('div', { className: 'dsc-stat' }, h('div', { className: 'dsc-stat-label' }, t('stats.local')), h('div', { className: 'dsc-stat-value' }, local.error ? '—' : (local.plugins?.length ?? 0))),
            h('div', { className: 'dsc-stat' }, h('div', { className: 'dsc-stat-label' }, t('stats.remote')), h('div', { className: 'dsc-stat-value' }, remote.loaded ? remote.pluginCount : '—')),
            h('div', { className: 'dsc-stat' }, h('div', { className: 'dsc-stat-label' }, t('stats.pending')), h('div', { className: 'dsc-stat-value' }, remote.loaded ? pendingCount : '—')),
            h('div', { className: 'dsc-stat' }, h('div', { className: 'dsc-stat-label' }, t('stats.devices')), h('div', { className: 'dsc-stat-value' }, remote.devices?.length ?? 0)),
          ),

          h(
            'div',
            { className: 'dsc-grid' },
            h(
              Card,
              {
                title: t('plan.title'),
                desc: connection.autoInstall ? t('plan.subtitle.autoOn') : t('plan.subtitle.autoOff'),
                actions: remote.loaded ? h('span', { className: 'dsc-chip' }, `r${remote.revision}`) : null,
              },
              local.error ? h('div', { className: 'dsc-empty' }, t('local.readError', { message: local.error })) : null,
              !local.error && !remote.loaded ? h('div', { className: 'dsc-empty' }, t('plan.loading')) : null,
              !local.error && remote.loaded && pendingCount === 0 && (pending.updates?.length ?? 0) === 0
                ? h(
                    React.Fragment,
                    null,
                    h('div', { className: 'dsc-clean' }, h('span', { className: 'dsc-clean-mark' }, h(GlyphCheck, { size: 18 })), h('span', null, busy ? t('plan.waitingApply') : t('plan.clean'))),
                    h('p', { className: 'dsc-card-foot' }, t('plan.remoteMeta', { plugins: remote.pluginCount, revision: remote.revision })),
                  )
                : null,
              !local.error && remote.loaded && pendingCount > 0
                ? h(
                    'div',
                    null,
                    (pending.install?.length ?? 0) > 0
                      ? h(
                          'div',
                          { className: 'dsc-plan-group' },
                          h('div', { className: 'dsc-plan-heading' }, h(GlyphArrowDown, { size: 13 }), t('plan.toInstall'), h('span', { className: 'dsc-count' }, `· ${pending.install.length}`)),
                          h(
                            'div',
                            { className: 'dsc-list' },
                            pending.install.map((item) =>
                              h(
                                'div',
                                { className: 'dsc-row', key: `install-${item.name}` },
                                h('span', { className: 'dsc-chip brand' }, t('plan.chip.install')),
                                h('div', { className: 'dsc-row-main' }, h('span', { className: 'dsc-row-name', title: item.name }, item.name), h('span', { className: 'dsc-row-meta' }, t(`kinds.${item.kind}`))),
                                h('span', { className: 'dsc-row-side' }, item.version),
                              ),
                            ),
                          ),
                        )
                      : null,
                    (pending.remove?.length ?? 0) > 0
                      ? h(
                          'div',
                          { className: 'dsc-plan-group' },
                          h('div', { className: 'dsc-plan-heading' }, h(GlyphArrowUp, { size: 13 }), t('plan.toRemove'), h('span', { className: 'dsc-count' }, `· ${pending.remove.length}`)),
                          h(
                            'div',
                            { className: 'dsc-list' },
                            pending.remove.map((item) =>
                              h(
                                'div',
                                { className: 'dsc-row', key: `remove-${item.name}` },
                                h('span', { className: 'dsc-chip bad' }, t('plan.chip.remove')),
                                h('div', { className: 'dsc-row-main' }, h('span', { className: 'dsc-row-name', title: item.name }, item.name), h('span', { className: 'dsc-row-meta' }, t('plan.removeMeta'))),
                              ),
                            ),
                          ),
                        )
                      : null,
                    h('p', { className: 'dsc-card-foot' }, t('plan.remoteMeta', { plugins: remote.pluginCount, revision: remote.revision })),
                  )
                : null,
              (pending.updates?.length ?? 0) > 0
                ? h(
                    'div',
                    { className: 'dsc-plan-group' },
                    h('div', { className: 'dsc-plan-heading' }, h(GlyphInfo, { size: 13 }), t('plan.versionDiff'), h('span', { className: 'dsc-count' }, `· ${pending.updates.length}`)),
                    h(
                      'div',
                      { className: 'dsc-list' },
                      pending.updates.map((item) =>
                        h(
                          'div',
                          { className: 'dsc-row', key: `update-${item.name}` },
                          h('span', { className: 'dsc-chip warn' }, t('plan.chip.update')),
                          h('div', { className: 'dsc-row-main' }, h('span', { className: 'dsc-row-name', title: item.name }, item.name), h('span', { className: 'dsc-row-meta' }, `${item.localVersion} → ${item.remoteVersion}`)),
                        ),
                      ),
                    ),
                    h('p', { className: 'dsc-card-foot' }, t('plan.updateHint')),
                  )
                : null,
            ),

            h(
              Card,
              { title: t('local.title'), desc: t('local.subtitle'), actions: h('span', { className: 'dsc-chip' }, String(local.plugins?.length ?? 0)) },
              (local.plugins?.length ?? 0) === 0
                ? h('div', { className: 'dsc-empty' }, t('local.empty'))
                : h(
                    'div',
                    { className: 'dsc-list' },
                    local.plugins.map((plugin) =>
                      h(
                        'div',
                        { className: 'dsc-row', key: plugin.name },
                        h(
                          'div',
                          { className: 'dsc-row-main' },
                          h('span', { className: 'dsc-row-name', title: plugin.name }, plugin.name),
                          h('span', { className: 'dsc-row-meta' }, t(`kinds.${plugin.kind}`)),
                        ),
                        h('span', { className: 'dsc-row-side' }, plugin.enabled === false ? h('span', { className: 'dsc-chip warn' }, t('local.disabled')) : null, h('span', null, plugin.version)),
                      ),
                    ),
                  ),
              (local.skippedCount ?? 0) > 0
                ? h('p', { className: 'dsc-card-foot' }, t('local.skipped', { local: totalSkipped.local ?? 0, official: totalSkipped.official ?? 0, unsupported: totalSkipped.unsupported ?? 0 }))
                : null,
            ),
          ),

          h(
            'div',
            { className: 'dsc-grid' },
            h(
              Card,
              { title: t('prefs.title'), desc: t('prefs.subtitle'), className: 'dsc-prefs' },
              pendingSetting
                ? h(
                    'div',
                    { className: 'dsc-confirm', role: 'alertdialog', 'aria-labelledby': 'dsc-apply-confirm-title', 'aria-describedby': 'dsc-apply-confirm-desc' },
                    h(
                      'div',
                      { className: 'dsc-confirm-copy' },
                      h('div', { className: 'dsc-confirm-title', id: 'dsc-apply-confirm-title' }, t('prefs.confirmTitle')),
                      h(
                        'div',
                        { className: 'dsc-confirm-desc', id: 'dsc-apply-confirm-desc' },
                        t('prefs.confirmBody', { names: (pending.remove ?? []).map((item) => (item.version ? `${item.name}@${item.version}` : item.name)).join('、') }),
                      ),
                    ),
                    h(Btn, { kind: 'ghost', disabled: actionLocked, onClick: () => setPendingSetting(null) }, t('prefs.cancel')),
                    h(Btn, { kind: 'dangerSolid', disabled: actionLocked, onClick: () => void applySetting(pendingSetting, true) }, t('prefs.confirm')),
                  )
                : null,
              h(
                'div',
                { className: 'dsc-prefs-list' },
                h(SwitchRow, {
                  className: 'dsc-pref-row',
                  title: t('prefs.autoSync.title'),
                  desc: t('prefs.autoSync.desc'),
                  checked: connection.autoSync,
                  disabled: actionLocked,
                  onChange: (value) => void setSetting('autoSync', value),
                  label: t('prefs.autoSync.title'),
                }),
                h(SwitchRow, {
                  className: 'dsc-pref-row',
                  title: t('prefs.autoInstall.title'),
                  desc: t('prefs.autoInstall.desc'),
                  checked: connection.autoInstall,
                  disabled: actionLocked,
                  onChange: (value) => void setSetting('autoInstall', value),
                  label: t('prefs.autoInstall.title'),
                }),
              ),
            ),
            h(
              Card,
              { title: t('devices.title'), desc: t('devices.subtitle'), actions: remote.devices?.length ? h('span', { className: 'dsc-chip' }, String(remote.devices.length)) : null },
              (remote.devices?.length ?? 0) === 0
                ? h('div', { className: 'dsc-empty' }, t('devices.empty'))
                : h(
                    'div',
                    null,
                    remote.devices.map((device, index) =>
                      h(
                        'div',
                        { className: `dsc-device-row${device.current ? ' current' : ''}`, key: `${device.name}-${index}` },
                        h('span', { className: 'dsc-device-icon' }, h(GlyphDevice, { size: 14 })),
                        h(
                          'div',
                          { className: 'dsc-device-main' },
                          h('div', { className: 'dsc-device-name' }, h('span', null, device.name), device.current ? h('span', { className: 'dsc-chip good' }, t('devices.this')) : null),
                          h('div', { className: 'dsc-device-meta' }, `${device.dsh ? `DSH ${device.dsh}` : ''}${device.platform ? `${device.dsh ? ' · ' : ''}${device.platform}` : ''}`),
                          h('div', { className: 'dsc-device-meta' }, t('devices.last', { time: formatTime(device.updatedAt ? Date.parse(device.updatedAt) : 0) })),
                        ),
                      ),
                    ),
                  ),
            ),
          ),

          h(
            Card,
            {
              title: t('history.title'),
              actions:
                history.length > 0
                  ? h(
                      Btn,
                      {
                        kind: 'ghost',
                        disabled: actionLocked,
                        onClick: async () => {
                          const result = await run('clear-history', {}, { label: 'clear-history' });
                          if (result.ok) pushToast(t('toast.historyCleared'), 'success');
                          else pushToast(result.displayMessage ?? result.message ?? t('toast.failed'), 'error');
                        },
                      },
                      t('history.clear'),
                    )
                  : null,
            },
            history.length === 0
              ? h('div', { className: 'dsc-empty' }, t('history.empty'))
              : h(
                  'div',
                  { className: 'dsc-history' },
                  history.map((entry, index) =>
                    h(
                      'div',
                      { className: `dsc-history-row${entry.ok === false ? ' fail' : ''}`, key: `${entry.at}-${index}` },
                      h('span', { className: 'dsc-history-time' }, formatTime(entry.at)),
                      h('span', { className: `dsc-chip ${entry.ok === false ? 'bad' : entry.kind === 'push' || entry.kind === 'install' || entry.kind === 'remove' || entry.kind === 'connect' ? 'good' : ''}` }, t(`history.kind.${entry.kind}`)),
                      h(
                        'div',
                        { className: 'dsc-history-copy' },
                        h('div', { className: 'dsc-row-name' }, historyText(entry)),
                        entry.detail ? h('div', { className: `dsc-history-detail${entry.ok === false ? ' bad' : ''}` }, entry.detail) : null,
                      ),
                    ),
                  ),
                ),
            history.some((entry) => entry.kind === 'remove') ? h('p', { className: 'dsc-card-foot' }, t('history.reinstallHint')) : null,
          ),
        );
      };

      return h(
        'div',
        { className: 'dsc-page' },
        h('style', null, CSS),
        h(
          'div',
          { className: 'dsc-scroll' },
          h(
            'div',
            { className: 'dsc-inner' },
            h(
              'header',
              { className: 'dsc-head' },
              Btn({ children: [h(GlyphBack, { key: 'glyph' }), t('back.label')], kind: 'ghost', className: 'dsc-back', title: t('back.title'), onClick: exitToHome }),
              h(
                'div',
                { className: 'dsc-head-main' },
                h('h2', { className: 'dsc-title' }, t('page.title')),
                h('p', { className: 'dsc-subtitle' }, t(connected ? 'page.subtitle.connected' : 'page.subtitle.setup')),
              ),
              h(
                'div',
                { className: 'dsc-head-actions' },
                h('span', { className: 'dsc-status' }, h('span', { className: `dsc-dot ${statusTone}` }), h('span', null, t(statusKey))),
                Btn({
                  children: t('common.refresh'),
                  kind: 'ghost',
                  disabled: actionBusy === 'refresh' || state.status === 'loading',
                  onClick: () => void load(false),
                }),
              ),
            ),

            state.status === 'error' && state.data === undefined
              ? h('div', { className: 'dsc-error', role: 'alert' }, t('common.error', { message: localizedError(t, state.error, errorMessageOf(state.error, '')) }))
              : null,
            state.status === 'error' && state.data !== undefined
              ? h('div', { className: 'dsc-banner bad', role: 'alert' }, h('div', { className: 'dsc-banner-icon' }, h(GlyphAlert, { size: 15 })), h('div', { className: 'dsc-banner-copy' }, h('div', { className: 'dsc-banner-title' }, t('common.error', { message: localizedError(t, state.error, errorMessageOf(state.error, '')) }))))
              : null,

            data === undefined && state.status !== 'error'
              ? h('div', { className: 'dsc-loading' }, h(Spinner, { size: 17 }), t('common.loading'))
              : null,
            data === undefined && state.status === 'error'
              ? h(
                  'div',
                  { className: 'dsc-card' },
                  h(
                    Btn,
                    {
                      kind: 'primary',
                      onClick: () => void load(true),
                    },
                    t('common.refresh'),
                  ),
                )
              : null,
            data !== undefined ? (connected ? renderConnected() : renderSetup()) : null,
          ),
        ),
        h('div', { className: 'dsc-toasts', 'aria-live': 'polite' }, toasts.map((toast) => h('div', { key: toast.id, className: `dsc-toast ${toast.tone ?? ''}` }, toast.message))),
      );
    }

    function GlyphArrowDown({ size = 13 }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M12 4v15M6 13l6 6 6-6' }),
      );
    }

    function GlyphArrowUp({ size = 13 }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M12 20V5M6 11l6-6 6 6' }),
      );
    }

    function GlyphInfo({ size = 13 }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('circle', { cx: 12, cy: 12, r: 8.5 }),
        h('path', { d: 'M12 10.5V16' }),
        h('circle', { cx: 12, cy: 7.6, r: 0.8, fill: 'currentColor', stroke: 'none' }),
      );
    }

    function PanelIcon(props) {
      return h('span', { style: { display: 'inline-flex', opacity: props?.active ? 1 : 0.82 } }, h(GlyphCourier, { size: props?.size ?? 20 }));
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      apply(ctx) {
        for (const [locale, dict] of [
          ['zh', zh],
          ['en', en],
        ]) {
          try {
            ctx.effect(() => ctx.locale.register(NS, locale, dict));
          } catch (error) {
            console.warn(`[dsh-sync-courier] could not register locale ${locale}`, error);
          }
        }

        const bound = ctx.locale.bind(NS);
        const translate = (key) => {
          const value = bound(key);
          return value && value !== key ? value : (zh[key] ?? en[key] ?? key);
        };

        function TranslatedPage() {
          const t = React.useCallback((key, vars) => interpolate(translate(key), vars), []);
          return h(Page, { t, ctx });
        }

        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 7,
              label: () => translate('nav.label'),
            },
            PanelIcon,
          ),
        );

        ctx.slots.inject('main', () =>
          ctx.slots.register(
            {
              name: 'main',
              key: PANEL_ID,
              locale: NS,
            },
            TranslatedPage,
          ),
        );
      },
    };
  },
});
