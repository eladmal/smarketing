# ניתוב לידים - tech.smarkethink.co.il (n8n)

קובץ: `smarkethink-tech-lead-routing.json` (מיובא כבוי)

## הזרימה

```
טופס בדף ← Cloudflare /api/lead ← Webhook ב-n8n
  ← בדיקת סוד (X-Webhook-Secret)  ── לא תואם ← 401
  ← נרמול ליד
  ← תשובה 200 לדף (מיד, כדי שהגולש לא יחכה)
  ← במקביל:
      ├ Google Sheets - שורה חדשה
      ├ Crm2Lead - יצירת ליד
      ├ Gmail - התראה מיידית
      └ Gmail - אישור לליד (כבוי כברירת מחדל)
```

כל אחד משלושת היעדים מוגדר "continue on error": אם אחד נופל, השניים האחרים עדיין רצים, והליד לא הולך לאיבוד.

## הקמה

1. n8n ← Workflows ← Import from File ← בוחרים את קובץ ה-JSON.
2. ממלאים את ה-placeholders:

| Node | שדה | מה להכניס |
|---|---|---|
| בדיקת סוד | Value 2 | מחרוזת סודית ארוכה (למשל 40 תווים אקראיים). אותה מחרוזת נכנסת ל-Cloudflare |
| Google Sheets - שורה חדשה | Credential + Document ID | חיבור Google, ומזהה הגיליון (מה-URL) |
| Crm2Lead - יצירת ליד | URL + שמות השדות | כתובת ה-API/הטופס של Crm2Lead ושמות השדות שהוא מצפה להם |
| Gmail - התראה מיידית | Credential + Send To | חיבור Gmail ותיבת היעד להתראות |

3. בגיליון יוצרים לשונית בשם `Leads` עם שורת כותרות (בדיוק השמות האלה):

```
name | phone | email | company | has_marketing_manager | utm_source | utm_medium | utm_campaign | utm_content | gclid | fbclid | page | source | submitted_at | received_at_il | status
```

4. מעתיקים את ה-**Production URL** מ-node ה-Webhook.
5. ב-Cloudflare Pages ← הפרויקט `smarkethink-tech` ← Settings ← Variables and Secrets, מוסיפים שני Secrets:
   - `LEAD_WEBHOOK_URL` = ה-Production URL מ-n8n
   - `LEAD_WEBHOOK_SECRET` = אותה מחרוזת מ"בדיקת סוד"
   ואז Redeploy כדי שהמשתנים ייכנסו.
6. מפעילים את ה-workflow (Active) רק אחרי בדיקה.

## בדיקה

לפני ההפעלה, עם ה-**Test URL** של ה-Webhook ("Listen for test event"):

```
curl -X POST "<TEST_URL>" \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Secret: <הסוד>" \
  -d '{"name":"בדיקה","phone":"0500000000","company":"בדיקה","utm_source":"test","source":"tech.smarkethink.co.il"}'
```

צריך לראות: שורה בגיליון, ליד ב-Crm2Lead, מייל התראה, ותשובה `{"ok":true}`.
בלי הכותרת או עם סוד שגוי: `401`.

אחרי ההפעלה - ליד בדיקה אמיתי דרך הטופס ב-tech.smarkethink.co.il.

## אישור אוטומטי לליד

ה-node "Gmail - אישור לליד" כבוי. מדליקים אותו רק אחרי שהטקסט אושר. הוא שולח רק אם הליד השאיר אימייל (אחרת הוא נכשל בשקט ולא עוצר את השאר).
