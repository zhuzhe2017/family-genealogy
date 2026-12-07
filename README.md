# 数字家谱（Family Genealogy）

数字家谱 SaaS 系统，支持家族成员管理、家谱树、字辈、文化典籍、宗亲聚会、祭祀祈福、命理运势等功能，包含微信小程序端、家族管理后台和平台管理后台。

## 技术栈

| 端 | 技术 |
|----|------|
| 后端 | NestJS 10 + TypeORM 0.3 + MySQL 8 + JWT |
| 平台管理后台 | Vue 3 + Vite 8 + Naive UI + UnoCSS |
| 家族管理后台 | Vue 3 + Vite 8 + Naive UI + UnoCSS |
| 微信小程序 | 原生微信小程序 |
| 移动端（验证） | Expo + React Native + Skia |

## 项目结构

```
family-genealogy/
├── server/              # NestJS 后端 API
├── web-admin/           # 平台管理后台（B 端运营）
├── tenant-web/          # 家族管理后台（家族管理员）
├── mini-program/        # 微信小程序（C 端用户）
├── mobile-p0/           # 家谱树 Skia 渲染性能验证
├── preview/             # 小程序预览辅助工具
├── docs/                # 项目文档
├── scripts/             # 部署、备份、运维脚本
├── docker-compose.yml   # Docker 编排
└── .github/workflows/   # CI/CD 流水线
```

## 环境要求

- Node.js >= 20.19.0
- pnpm >= 10.5.0
- MySQL 8.0+
- 微信开发者工具（小程序开发）

## 快速开始

### 1. 安装依赖

```bash
# 根目录安装所有 workspace 依赖
pnpm install
```

### 2. 配置环境变量

```bash
# 复制后端环境变量模板
cp server/.env.example server/.env
# 编辑 server/.env，填入数据库、JWT、微信小程序等配置
```

### 3. 初始化数据库

```bash
# 使用 Docker 启动 MySQL
docker compose up -d mysql

# 等待 MySQL 健康检查通过后，执行建表脚本
docker compose exec -T mysql sh -c "mysql -uroot -p\$MYSQL_ROOT_PASSWORD \$MYSQL_DATABASE" < server/database/schema.sql
```

### 4. 启动开发服务

```bash
# 后端
cd server && pnpm start:dev

# 平台管理后台（新终端）
cd web-admin && pnpm dev

# 家族管理后台（新终端）
cd tenant-web && pnpm dev
```

### 5. 微信小程序

使用微信开发者工具打开 `mini-program/` 目录，配置 AppID 后即可预览。

## 常用命令

| 命令 | 作用 |
|------|------|
| `pnpm --filter family-genealogy-server test` | 运行后端单元测试 |
| `pnpm --filter family-genealogy-server build` | 构建后端 |
| `cd web-admin && pnpm typecheck` | 平台后台类型检查 |
| `cd tenant-web && pnpm typecheck` | 家族后台类型检查 |
| `cd web-admin && pnpm lint` | 平台后台代码检查 |
| `cd tenant-web && pnpm lint` | 家族后台代码检查 |

## 部署

### Docker Compose（推荐）

```bash
# 复制生产环境变量模板
cp .env.example .env
# 编辑 .env，填入生产配置

# 启动全部服务
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

详细部署说明见：
- [宝塔部署文档](docs/baota-deployment.md)
- [腾讯云部署文档](docs/tencent-cloud-deployment.md)
- [GitHub Environments 配置](docs/github-environments-setup.md)

## 文档

- [SaaS 化改造方案](docs/saas-transformation-plan.md)
- [会员技术方案](docs/membership-tech-design.md)
- [家谱树性能优化](docs/family-tree-performance-optimization.md)
- [回滚手册](docs/rollback-runbook.md)
- [后端 README](server/README.md)

## 许可证

UNLICENSED（私有项目）
