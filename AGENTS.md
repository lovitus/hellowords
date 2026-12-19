# HelloWords 项目文件

本项目的临时目录、工作副本、截图、日志、历史验收材料与下载成品统一存外置盘。禁止将这些内容写入 `~/.codex/private` 或 macOS 系统临时目录。

写入前用 `codex-artifact-dir.sh hellowords <批次>` 核对盘的身份，复用该批目录并显式设置 `TMPDIR`。可能含敏感信息的材料存入该盘的 HelloWords 加密卷。执行 `evidence-storage/mount-evidence.py` 核对或挂载该卷，确认成功后使用 `/Volumes/HelloWords-Evidence/<批次>/`。外盘或加密卷不可用时，暂停相应写入。保留日志、截图、凭据及归档在 Git 之外。

用户于 2026-12-01 长期授权 HelloWords 公开发布。每个完整批次经 GitHub 托管工作流构建、验收并完成审核后，直接用 Sites 将同一份成品发布到现有公开站 `hellowords-explore`，无需再次询问。每批只发布一次，并在当前交付游标记录线上版本和核验结果。
