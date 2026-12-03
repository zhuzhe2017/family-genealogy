-- ============================================================
-- cultural_dictionary 去重 + 加唯一约束
-- 修复：堂号等词条重复问题
-- ============================================================

USE `family_genealogy`;

-- Step 1：查看重复情况（确认）
SELECT `category`, `dict_key`, `surname`, COUNT(*) AS cnt
FROM `cultural_dictionary`
GROUP BY `category`, `dict_key`, `surname`
HAVING cnt > 1;

-- Step 2：删除重复，保留每组 id 最小的一条
-- 幂等：如果没有重复行，DELETE 影响 0 行
DELETE t1 FROM `cultural_dictionary` t1
INNER JOIN `cultural_dictionary` t2
  ON t1.`category` = t2.`category`
 AND t1.`dict_key` = t2.`dict_key`
 AND (t1.`surname` = t2.`surname` OR (t1.`surname` = '' AND t2.`surname` = ''))
WHERE t1.`id` > t2.`id`;

-- Step 3：把普通 idx_key 索引升级为唯一索引
-- 先删旧索引（旧索引不是 UNIQUE）
ALTER TABLE `cultural_dictionary` DROP INDEX `idx_key`;

-- 再加 UNIQUE 索引（category + dict_key + surname 三元组唯一）
-- surname 为空字符串 '' 时也参与唯一性判断
ALTER TABLE `cultural_dictionary`
  ADD UNIQUE KEY `uk_category_key_surname` (`category`, `dict_key`, `surname`);

-- 验证
SHOW INDEX FROM `cultural_dictionary` WHERE Key_name = 'uk_category_key_surname';
SELECT `category`, COUNT(*) FROM `cultural_dictionary` GROUP BY `category`;
