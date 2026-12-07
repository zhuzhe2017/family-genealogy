-- ============================================================
-- 为家族管理补充「导入」和「导出」权限
-- 适用：已部署的现有数据库（全新安装直接走 schema.sql 即可）
-- 幂等设计：INSERT IGNORE 避免重复执行报错
-- ============================================================

-- 1) 新增两条权限（若已存在则跳过）
INSERT IGNORE INTO `sys_permission` (`name`, `code`, `status`) VALUES
('家族导出', 'system:family:export', 1),
('家族导入', 'system:family:import', 1);

-- 2) 将新权限授予超级管理员角色（super）
--    超级管理员按约定拥有全部 system:% 权限，与 schema.sql 第 4 步口径一致
INSERT IGNORE INTO `sys_role_permission` (`role_id`, `permission_id`)
SELECT r.`id`, p.`id`
FROM `sys_role` r
CROSS JOIN `sys_permission` p
WHERE r.`code` = 'super'
  AND p.`code` IN ('system:family:import', 'system:family:export');

-- 3) 授予普通管理员（admin）同样的导入/导出能力
--    （如果希望仅超级管理员能导入，把下面这段整段删除即可）
INSERT IGNORE INTO `sys_role_permission` (`role_id`, `permission_id`)
SELECT r.`id`, p.`id`
FROM `sys_role` r
CROSS JOIN `sys_permission` p
WHERE r.`code` = 'admin'
  AND p.`code` IN ('system:family:import', 'system:family:export');

-- 4) 输出结果确认（可选，执行完可删）
-- SELECT p.`id`, p.`name`, p.`code`,
--        (SELECT COUNT(*) FROM `sys_role_permission` rp WHERE rp.`permission_id` = p.`id`) AS grantee_count
-- FROM `sys_permission` p
-- WHERE p.`code` IN ('system:family:import', 'system:family:export');
