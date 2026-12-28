# دليل بناء وتوقيع تطبيق أندرويد (APK) لتطبيق smax

يشرح هذا الدليل خطوة بخطوة كيفية تحويل تطبيق **smax** إلى ملف أندرويد (APK) باستخدام **Capacitor** على جهازك المحلي.

> **ملاحظة أمنية مهمة:** لا تضع أبداً مفتاح `GEMINI_API_KEY` داخل التطبيق أو داخل ملفات أندرويد. جميع وظائف الدراسة المحلية (المكتبة، قارئ PDF، الفهرس والبحث المحلي، المهام، الخطط، البطاقات، الحاسبة) تعمل بدون إنترنت وبدون أي مفتاح. المساعد الذكي فقط يتصل بسيرفرك السحابي حيث يُحفظ المفتاح بأمان في بيئة السيرفر.

---

## 1. المتطلبات الأساسية على جهازك

1. **Node.js** (الإصدار 20 أو أحدث): [https://nodejs.org](https://nodejs.org)
2. **Java JDK** (الإصدار 17 أو 21 — يُثبّت غالباً تلقائياً مع Android Studio).
3. **Android Studio**: [https://developer.android.com/studio](https://developer.android.com/studio)
   - أثناء التثبيت، تأكد من تفعيل:
     - **Android SDK**
     - **Android SDK Platform-Tools**
     - **Android SDK Build-Tools**

---

## 2. تجهيز المشروع وبناء نسخة الويب

افتح الطرفية (Terminal) داخل مجلد المشروع ونفّذ:

```bash
npm install
```

### ضبط عنوان السيرفر السحابي (اختياري لكن مهم للمساعد الذكي)
لأن التطبيق المثبّت يعمل من داخل WebView وليس من نفس نطاق السيرفر، عيّن رابط سيرفرك المنشور قبل البناء:

- على Linux / macOS:
  ```bash
  VITE_API_BASE_URL="https://your-smax-server.example.com" npm run build
  ```
- على Windows (PowerShell):
  ```powershell
  $env:VITE_API_BASE_URL="https://your-smax-server.example.com"
  npm run build
  ```

يمكن أيضاً للمستخدم تغيير عنوان السيرفر أو إدخاله لاحقاً من داخل التطبيق:
**الإعدادات → المساعد الذكي → عنوان السيرفر السحابي**.

---

## 3. إنشاء مجلد أندرويد ومزامنة الملفات

نفّذ الأمر التالي **مرة واحدة فقط** لإضافة منصة أندرويد:

```bash
npx cap add android
```

ثم في كل مرة تعدّل فيها الكود وتعيد البناء، نفّذ:

```bash
npm run build
npm run cap:sync
```

> ملاحظة: يعطّل التطبيق تسجيل الـ Service Worker تلقائياً عند العمل داخل Capacitor WebView لتجنب أي تعارض مع تحميل الملفات المحلية أو التخزين.

---

## 4. التحقق من وجود ملفات قارئ PDF العربية داخل التطبيق

قبل توليد ملف APK، تأكد أن ملفات `pdfjs` (وخصوصاً الخطوط وخرائط الأحرف العربية `cmaps`) نُسخت بالكامل إلى مجلد أصول أندرويد:

```bash
ls -la android/app/src/main/assets/public/pdfjs/
ls -la android/app/src/main/assets/public/pdfjs/cmaps/ | head
```

يجب أن تجد:
- `pdf.min.js` و `pdf.worker.min.js` (أو ملفات الحزمة)
- مجلد `cmaps/` (ويحتوي على ملفات `.bcmap` للخطوط العربية وCJK)
- مجلد `standard_fonts/` (إن وُجد في `dist/pdfjs/`)

إذا لم تجد `cmaps/`، تأكد من وجوده في `dist/pdfjs/cmaps/` بعد `npm run build` ثم أعد تشغيل `npm run cap:sync`.

---

## 5. فتح المشروع وبناء APK من Android Studio

افتح مشروع أندرويد:

```bash
npm run cap:open
```

انتظر حتى ينتهي Android Studio من مزامنة **Gradle**.

### أ) لبناء نسخة تجريبية (Debug APK)
1. من القائمة العلوية: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
2. بعد الانتهاء، تجد الملف في:
   `android/app/build/outputs/apk/debug/app-debug.apk`

### ب) لإنشاء مفتاح التوقيع (Keystore) وبناء نسخة موقّعة (Release APK)
1. من القائمة العلوية: **Build → Generate Signed Bundle / APK...**
2. اختر **APK** ثم **Next**.
3. اضغط **Create new...** لإنشاء ملف Keystore جديد:
   - احفظ الملف (مثلاً `smax-release.jks`) في مكان آمن **خارج** مستودع Git.
   - أدخل كلمة مرور قوية وبيانات الشهادة (Alias، Password، Name).
   - **مهم:** احتفظ بنسخة احتياطية من ملف Keystore وكلمات المرور؛ لا يمكنك تحديث التطبيق على أجهزة المستخدمين بدون نفس المفتاح.
4. اختر **release** ثم **Create**.
5. تجد ملف APK الموقّع في:
   `android/app/build/outputs/apk/release/app-release.apk`

---

## 6. التحقق النهائي من ملفات PDF داخل الـ APK

يمكنك فحص محتوى الـ APK للتأكد من تضمين ملفات `pdfjs` قبل توزيعه:

```bash
unzip -l android/app/build/outputs/apk/release/app-release.apk | grep "assets/public/pdfjs/" | head -n 30
```

كما يُنصح بتثبيت الـ APK على هاتف حقيقي واختبار:
1. فتح ملف PDF عربي **بدون اتصال بالإنترنت** (وضع الطيران).
2. البحث داخل المستندات وفهرستها محلياً.
3. زر الرجوع (Back) في أندرويد داخل القارئ والإعدادات والنوافذ المنبثقة.
4. المساعد الذكي بعد الاتصال بالإنترنت والتأكد من عمل رابط السيرفر السحابي.

---

## 7. الحفاظ على بيانات المستخدم والملفات المنزّلة على أندرويد

يعمل التطبيق الآن بتخزين مزدوج تلقائي (كما في التطبيقات الاحترافية العالمية):
- **على أندرويد (APK):** تُحفظ ملفات PDF، والوسائط، والرسومات، وحزم الترجمة بدون نت، ونسخة مرآة تلقائية لكل البيانات والإعدادات مباشرةً في نظام ملفات التطبيق الأصلي عبر `@capacitor/filesystem` داخل `Directory.Data` (`/data/user/0/com.smax.study/files/smax_vault/`) بكتابة ذرّية (`tmp` ثم `rename`) تمنع تلف الملفات عند الإغلاق المفاجئ، مع استعادة تلقائية صامتة إذا مُسحت ذاكرة WebView.
- **لا تغيّر `appId: 'com.smax.study'` ولا `androidScheme: 'https'`** في `capacitor.config.ts` ولا تترك `server.url` مفعّلاً في نسخة الإنتاج (Release).
- بعد أي تعديل، نفّذ دائماً: `npm run build && npm run cap:sync` (لتثبيت إضافتي `Filesystem` و`Share` داخل مشروع أندرويد لحفظ البيانات ومشاركة ملفات `.smax`) ثم أعد بناء APK **بنفس مفتاح التوقيع (Keystore)** فوق النسخة السابقة.

---

## 8. ملخص سريع للأوامر

| الغرض | الأمر |
|---|---|
| تثبيت الحزم | `npm install` |
| بناء نسخة الويب | `npm run build` |
| إضافة منصة أندرويد (مرة واحدة) | `npx cap add android` |
| مزامنة التغييرات مع أندرويد | `npm run cap:sync` |
| فتح Android Studio | `npm run cap:open` |

---

## 9. إظهار smax في قائمة «مشاركة» و«فتح باستخدام» لملفات `.smax` على أندرويد

تم تجهيز التطبيق بالكامل لاستقبال ملفات `.smax` ودمجها تلقائياً داخل المكتبة دون حذف أي بيانات (عبر `window.__SMAX_HANDLE_INCOMING_FILE__`). عند إنشاء مجلد `android/` لأول مرة بأمر `npx cap add android`، أضف المقطعين التاليين ليظهر التطبيق فعلياً في قائمة المشاركة والفتح في أندرويد:

### أ) في `android/app/src/main/AndroidManifest.xml` (داخل `<activity android:name=".MainActivity">`)
```xml
<!-- فتح ملف .smax مباشرة من مدير الملفات أو واتساب أو تيليجرام -->
<intent-filter>
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="content" />
    <data android:scheme="file" />
    <data android:mimeType="*/*" />
    <data android:host="*" />
    <data android:pathPattern=".*\\.smax" />
    <data android:pathPattern=".*\\..*\\.smax" />
</intent-filter>

<!-- الظهور داخل قائمة المشاركة (Share) عند إرسال ملف .smax -->
<intent-filter>
    <action android:name="android.intent.action.SEND" />
    <category android:name="android.intent.category.DEFAULT" />
    <data android:mimeType="application/x-smax" />
    <data android:mimeType="application/zip" />
    <data android:mimeType="application/octet-stream" />
</intent-filter>
```

### ب) في `android/app/src/main/java/com/smax/study/MainActivity.java`
```java
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        handleIncomingSmaxIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingSmaxIntent(intent);
    }

    private void handleIncomingSmaxIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        Uri uri = null;
        if (Intent.ACTION_VIEW.equals(action)) {
            uri = intent.getData();
        } else if (Intent.ACTION_SEND.equals(action)) {
            uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        }
        if (uri == null) return;

        final Uri finalUri = uri;
        new Thread(() -> {
            try {
                ContentResolver cr = getContentResolver();
                String fileName = "shared-package.smax";
                try (Cursor cursor = cr.query(finalUri, null, null, null, null)) {
                    if (cursor != null && cursor.moveToFirst()) {
                        int nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                        if (nameIdx >= 0) fileName = cursor.getString(nameIdx);
                    }
                }
                if (fileName == null || !fileName.toLowerCase().endsWith(".smax")) return;

                try (InputStream is = cr.openInputStream(finalUri);
                     ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    if (is == null) return;
                    byte[] buf = new byte[16384];
                    int read;
                    while ((read = is.read(buf)) != -1) out.write(buf, 0, read);
                    String b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
                    JSONObject payload = new JSONObject();
                    payload.put("fileName", fileName);
                    payload.put("mimeType", "application/x-smax");
                    payload.put("base64Data", b64);
                    final String js = "window.__SMAX_PENDING_INCOMING_FILES__ = window.__SMAX_PENDING_INCOMING_FILES__ || [];"
                        + "if (window.__SMAX_HANDLE_INCOMING_FILE__) { window.__SMAX_HANDLE_INCOMING_FILE__(" + payload + "); }"
                        + "else { window.__SMAX_PENDING_INCOMING_FILES__.push(" + payload + "); }";
                    runOnUiThread(() -> {
                        if (getBridge() != null && getBridge().getWebView() != null) {
                            getBridge().getWebView().evaluateJavascript(js, null);
                        }
                    });
                }
            } catch (Exception ignored) {}
        }).start();
    }
}
```

بعد ذلك نفّذ `npm run build && npm run cap:sync` ثم أعد بناء APK من Android Studio واختبره على هاتف حقيقي.

