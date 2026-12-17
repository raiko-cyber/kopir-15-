-- Пауза кода первого входа после 5 ошибок. Только добавляет колонку.
ALTER TABLE "PatientInvite" ADD COLUMN "lockedUntil" TIMESTAMP(3);
