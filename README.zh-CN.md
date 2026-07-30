# hass-refactor 中文说明

[English README](README.md)

**在重命名 Home Assistant 实体之前，先准确知道哪些引用会断。**

hass-refactor 是一个零运行时依赖的离线 CLI。它扫描你导出的 Home
Assistant 配置，查找准备重命名的实体 ID，阻止已知冲突，生成带
SHA-256 防漂移保护的迁移计划，将安全引用替换写入一个**全新副本**，并
提供可验证、可回滚的事务收据。

## 它不是空壳

仓库自带可运行的脱敏示例，覆盖：

- YAML 自动化、脚本、场景和 Lovelace 仪表盘；
- Jinja 模板；
- Node-RED flows；
- ESPHome YAML；
- AppDaemon 源码；
- Home Assistant `.storage` 实体注册表和存储模式仪表盘。

执行：

```bash
npm ci
npm run demo
```

会真实完成 2 个实体迁移计划、8 个文件中的 16 处自动替换、4 处人工
审查引用、迁移副本、原文件备份、HTML/SARIF 报告和最终验证。

## 安全边界

- 永不原地修改源目录；
- 目标目录必须不存在；
- `secrets.yaml` 不扫描，只原样复制；
- `.storage` 和程序源码只报告，不自动修改；
- 计划后文件发生变化时，因 SHA-256 不一致而拒绝执行；
- 回滚前同时校验当前文件和原始备份，任何漂移都会停止；
- 实体本身必须通过 Home Assistant 支持的界面或 API 重命名，禁止直接
  修改 `.storage`。

## 实际使用

准备重命名表：

```json
{
  "light.lounge_lamp": "light.reading_lamp",
  "sensor.lounge_temperature": "sensor.living_room_temperature"
}
```

生成审查材料：

```bash
hass-refactor plan ./ha-config \
  --map ./renames.json \
  --out ./artifacts/plan.json \
  --html ./artifacts/plan.html \
  --sarif ./artifacts/hass-refactor.sarif
```

写入全新副本并验证：

```bash
hass-refactor apply ./artifacts/plan.json \
  --source ./ha-config \
  --out ./ha-config-migrated

hass-refactor verify ./artifacts/plan.json \
  --target ./ha-config-migrated \
  --json ./artifacts/verify.json
```

回滚迁移副本：

```bash
hass-refactor rollback \
  ./ha-config-migrated/.hass-refactor/receipt.json \
  --target ./ha-config-migrated
```

## 验收命令

```bash
npm ci
npm run release:check
```

该门禁包括语法/格式/JSON 检查、单元与集成测试、覆盖率阈值、端到端
示例、安全扫描、相隔运行的确定性打包对比、内部 tar 元数据检查、
SHA-256 清单和发布收据。

完整的失败修复表、格式支持范围、退出码和限制，请阅读
[英文 README](README.md)、[故障排查](docs/TROUBLESHOOTING.md)与
[安全模型](docs/SAFETY.md)。
