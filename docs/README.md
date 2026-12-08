# Документация проекта

Image Converter — офлайн-конвертер изображений для Windows и Linux.

- [Правила координатора](../CLAUDE.md) и [процесс SDD](sdd/README.md).
- Описание, установка и сборка: [English](../README.md), [Русский](../README.ru.md), [Deutsch](../README.de.md).
- [Релиз 1.0.0: CI, публикация и README](specs/release-v1.md) — утверждённые требования v2: авторелиз при push в `master`; первый релиз ожидается.
- [Архитектура](architecture/README.md), [компоненты](architecture/components/README.md).
- Роли агентов: `.claude/agents/` ([documenter](../.claude/agents/documenter.md),
  [test-analyst](../.claude/agents/test-analyst.md), [test-writer](../.claude/agents/test-writer.md),
  [reviewer](../.claude/agents/reviewer.md)); [задания](tasks/README.md).
- [Спецификации](specs/README.md) — требования и приёмка утверждённых работ.
- [Тестовые сценарии и требования к автотестам](tests/README.md).
- [Отчёты и рабочие списки](changelog/README.md).
- [Итоги изменений](changelog/summaries/README.md).
- [Архитектура конвертера](architecture/README.md), [итоги пакета 1](changelog/summaries/2026-12-07_214500_batch1.md), [открытые вопросы](changelog/flags.md).
- [Сообщения коммитов](commits/README.md).

Шаблоны находятся в docs/sdd и отделены от фактических заданий и результатов.
Процесс SDD описывает перенос структуры в другой проект.
