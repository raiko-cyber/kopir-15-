-- Счётчик ошибок входа в базе (раньше был в памяти). Только добавляет таблицу.
CREATE TABLE "LoginThrottle" (
    "key" TEXT NOT NULL,
    "n" INTEGER NOT NULL DEFAULT 0,
    "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "until" TIMESTAMP(3),

    CONSTRAINT "LoginThrottle_pkey" PRIMARY KEY ("key")
);
