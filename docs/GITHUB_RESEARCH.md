# GitHub 同类项目调研

调研日期：2026-12-26。目标运行环境：Windows 上的 DeepSeek Harness `0.3.0-rc.4` 桌面版。

## 需求对照

目标不是「备份一个能导出的清单」，而是两台电脑的插件集自动收敛：

1. A 新装一个插件，B 下次打开 DSH 或运行中下一次检查时自动安装；
2. A 删除一个插件，B 自动卸载；B 的增删同样回到 A；
3. 不需要手动点上传、拉取、逐项勾选或重启才能安装；
4. 不把插件配置、密钥、聊天和本机路径插件一起搬走。

## 找到的相关项目

以下信息来自 GitHub 仓库页面、README、`package.json` 与关键源文件（截至调研日）。这是针对本需求的工程筛选，不是完整榜单，也不是对所有代码的安全性审计。

| 项目 | 最近状态（调研日） | 机制 | 新增自动安装 | 删除自动卸载 | 结论 |
| --- | --- | --- | --- | --- | --- |
| [FrozMN/dsh-press](https://github.com/FrozMN/dsh-press) | v0.1.1；MIT；声明 `^0.3.0-rc.2`，README 称在 rc.4 验证；基于 Wystan68 的项目 | 同步码，或 Cloudflare Worker + KV 的端到端加密中转；同步第三方 bundle 的安装/启用状态 | ❌ 自动拉取只应用非安装改动；新增插件始终本机确认 | 只同步开关变化；不卸载插件 | 最接近当前版本，但方向是「同步启停」，且依赖额外中转或手动同步码。适合作为兼容性参考 |
| [Wystan68/dsh-plugin-sync](https://github.com/Wystan68/dsh-plugin-sync) | v0.1.0；MIT；最初项目 | 同上 | ❌ | ❌ | dsh-press 的上游；面向更早的 DSH 版本 |
| [shihangya/plugin-sync](https://github.com/shihangya/plugin-sync) | v1.0.0；MIT；`engines.dsh` 接受 0.2.x、排除 0.3.0 | GitHub OAuth Device Flow；REST 把第三方 bundle 的 `manifest.json` 写进 GitHub 仓库；无本地 git | ❌ 手动「上传」「拉取」；拉取逐个 `installBundle` | ❌ 只安装缺失，绝不卸载 | 传输思路可借鉴，但版本约束和手动流程不满足 |
| [Jfreey/dsh-plugin-sync](https://github.com/Jfreey/dsh-plugin-sync) | v0.1.0；MIT；README 声明 DSH 0.2.x；最后推送 2026-11-05 | 私有 GitHub 保存版本、脱敏配置和 `link:` 插件源码快照；定时拉取差异 | ❌ 明确「差异只展示，绝不自动应用」，没有用户点击就不写入/安装 | ❌ 恢复是缺失插件、版本替换、配置白名单的逐项确认 | 备份恢复能力更强，但不是自动增删；覆盖配置与本地源码思路更重 |
| [kasshuang/dsh-plugin-profile-sync](https://github.com/kasshuang/dsh-plugin-profile-sync) | v0.2.3；MIT；`engines.dsh` 仍限制 <0.3.0；需要自己注册 OAuth App | 私有 GitHub 或云盘文件夹保存插件名称、版本、启停和白名单设置 | ❌ 拉取后要勾选再「应用所选」 | ❌ 只应用选中项，不删除本机独有 | README 里 `autoSync` 写着「预留」；需要作者提供 OAuth Client ID |
| [lldwb/dsh-env-sync](https://github.com/lldwb/dsh-env-sync) | MIT；近期仍在更新；主要面向 Windows | WebDAV 同步 profile/home 文件、`.credentials.yaml`、本地插件源码及 lockfile；可导出自解压 EXE | ❌ 自动只上传；下载要手动点，重启 DSH 生效 | 下载是整份配置覆盖，不是插件集增量同步 | 范围很大、会覆盖配置并默认带凭据；不符合仅同步插件增删的诉求 |
| [dsh-market/dsh-market](https://github.com/dsh-market/dsh-market) | 约 15.5k stars；MIT；活跃 | 插件市场；设置里有「备份与恢复」，导出备份再导入 | ❌ | ❌ | 成熟的插件发现/安装入口；备份恢复是手动迁移，不是持续同步 |
| [rockzhang-cit/dsh-plugin-sync](https://github.com/rockzhang-cit/dsh-plugin-sync) | v0.1.0；MIT；2026-12-04 推送 | 监听同一台电脑上 Desktop 与 `dsh web` 两个 profile，自动合并 bundle 依赖和锁定版本 | 同机自动 | 同机按规则合并，跨机不适用 | 名字很像，但解决的是同一台机器不同 profile，不是两台电脑 |
| [EvelynShiao/dsh-sync-plugin](https://github.com/EvelynShiao/dsh-sync-plugin) | 自用改造版；GitCode 为主 | Git 仓库同步 skills、sessions、settings、plugins 声明、memory 等 | 需手动上传/下载，配置类覆盖本地 | 整组配置镜像，不是插件管理器的卸载流程 | 面很广，强依赖 git 与具体环境，和本需求不匹配 |
| [hllshiro/dsh-plugin-sync](https://github.com/hllshiro/dsh-plugin-sync) | 2026-12-25 更新 | 用 Verdaccio 缓存 npm 包、维护 DSH 索引，内网共享 storage 做离线安装 | 安装来自内网镜像，不是设备间同步 | 不适用 | 解决隔离网络取包，不是电脑间自动同步 |
| [dieWehmut/dsh-plugin-peer-sync](https://github.com/dieWehmut/dsh-plugin-peer-sync) | v0.1.0；Node ≥22 | CLI；通过 SSH 读取节点并显式 `--apply`，有只读规划与冲突保护 | 有显式 apply | 默认保留额外插件，显式 `--uninstall extra` | 面向会配置 SSH 的管理员；不是打开 DSH 自动同步的常驻面板，也无 0.3 集成说明 |
| [vIKUNv/dsh-plugin-sync](https://github.com/vIKUNv/dsh-plugin-sync) | v0.2.11 | 「双端接力」打包另一插件的存档/记忆，用 Syncthing 中转目录手动导出恢复 | 不适用 | 不适用 | 同名但领域不同，是某个插件数据的迁移 |

还检索到 `tangyixiao/dsh-plugins-sync`（插件目录排行/预装集合）、`Jeremyly/dsh-plugin-offline-sync`（离线脚本迁移）、`QcWyGm/dsh-config-sync-plugin`（退出后 Git 脚本同步大范围配置与会话）等，均不是「打开 DSH 自动增删另一台电脑第三方插件」的轻量方案。

## 为什么最终自己实现

相似项目确实存在，而且 `dsh-press` 已经证明了常驻面板、凭据服务与插件管理器接口在 0.3.0-rc.4 可行。但没有一个现成项目同时满足下面几点：

- 以「最终插件集合」为准，而不是只同步清单预览或启停开关；
- 新装无需逐项点击确认，且首次打开就触发；
- 删除会向其它电脑传播，卸载后重装也能恢复；
- 无需部署 Cloudflare Worker、配置自建 OAuth App、安装 git 或配置 SSH；
- 默认不携带插件配置、密钥、会话或本地路径。

因此 `dsh-sync-courier` 是独立实现，没有把上述任何项目作为运行时依赖或直接打包它们的代码。它参考了 MIT 项目公开的 DSH 集成模式，致谢与原许可文本见包根 `NOTICE`。

## 本实现与现成方案的关键取舍

- **传输**：只使用 GitHub Contents API 读写一个私有仓库文件。每个电脑的 Token 留在本机凭据记录。
- **状态**：单调递增 `seq` 的事件 + 墓碑；不依赖设备系统时钟来判定谁更新。并发写用 SHA 乐观锁，冲突时重读合并重试。
- **应用**：只调用 DSH 插件管理器：新增用 `installBundle(spec, { enabled, expected })`，删除用 `removeBundle(name)`；不直接改 profile 文件，不执行任意 shell。
- **安全**：强制私有仓库；安装 spec 白名单；限制文档大小与条目数；远端格式异常直接报错不覆盖；自动应用可以整体关闭做纯预览。
- **明确不做**：版本自动升降级、启停状态自动追随、本地链接插件跨机复制、配置/密钥/会话同步。这些都能做，但会显著扩大权限与回滚风险，不属于本次「插件增删同步」的最小闭环。
