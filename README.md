# qolk bot

Приложение, в котором боты пишутся на Python.

**Скачать APK:** https://github.com/kikorikkikorik76-png/qolk/releases/latest/download/qolk-bot.apk

## Сервер (один раз, можно с телефона)

1. Зайди на dash.cloudflare.com.
2. Workers & Pages → Create application → GitHub → репозиторий `qolk`.
3. Имя проекта `qolk`, Root directory `server`, Build command пусто, Deploy command `npx wrangler deploy`. Save and Deploy.
4. В созданном Worker: Settings → Variables and Secrets → Add → тип **Secret**, имя `PASSWORD`, значение — свой длинный пароль (минимум 6 символов). Deploy.
5. Открой адрес Worker в браузере: должно быть `{"app":"qolk","ready":true}`.
6. В приложении впиши этот адрес и пароль.

Пароль и токены ботов в репозиторий не клади.

## Как писать команды

| Код | Что делает |
|---|---|
| `print("привет")` | бот пишет сообщение |
| `input()` | текст после команды: `/say ку` → `ку` |
| `print("жми", button="start")` | кнопка, запускает команду `start` |
| `print("жми", button=("Начать", "start"))` | кнопка со своей подписью |
| `print("меню", button=["a", "b"])` | несколько кнопок |
| `print(photo, "подпись")` | отправляет файл из переменной `photo` |
| `user_id`, `user_name` | кто пишет |

Файл: вкладка «Чат» → 📎 → назови переменную латиницей.

Переменные общие для всех команд и всех пользователей бота:

```python
count = globals().get("count", 0) + 1
print("Команду вызвали", count, "раз")
```

## Ограничения

- Это MicroPython: обычный синтаксис, модули `random`, `time`, `math`, `json`, `re`; `pip`-библиотек нет.
- Между командами сохраняются числа, строки, списки, словари, множества и файлы; функции и классы — нет.
- Файл до 10 МБ, до 30 `print` за команду.
- Бесконечный цикл Cloudflare обрывает по лимиту времени.

## ИИ

Вкладка «🔑 Ключ»: вставь API-ключ (Claude, OpenAI, Gemini, OpenRouter или Groq). Вкладка «ИИ»: напиши, что сделать, например «сделай казино в боте @имя_бота». Последнее изменение можно отменить.
