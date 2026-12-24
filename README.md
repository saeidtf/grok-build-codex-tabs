# Codex Tabs — History & Usage

[English](#english) · [فارسی](#فارسی)

## English

Open Codex conversations in tabs alongside your files. Search local history, pin chats for the current workspace and check your remaining quota without leaving the editor.

[![Codex Tabs demo showing separate chat tabs, project search, Shared Chat and remaining quota](https://raw.githubusercontent.com/saeidtf/grok-build-codex-tabs/ec32ebec03bca20ab0d4dd6d22e860dd816e22eb/media/codex-tabs-demo.gif)](https://raw.githubusercontent.com/saeidtf/grok-build-codex-tabs/ec32ebec03bca20ab0d4dd6d22e860dd816e22eb/media/codex-tabs-demo.mp4)

[Download the 25-second English demo (MP4)](https://raw.githubusercontent.com/saeidtf/grok-build-codex-tabs/ec32ebec03bca20ab0d4dd6d22e860dd816e22eb/media/codex-tabs-demo.mp4) · [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=saeidtf.grok-build-codex-tabs) · [Open VSX](https://open-vsx.org/extension/saeidtf/grok-build-codex-tabs)

Install the same extension on **Windows, Linux or macOS**. Open a trusted local workspace in VS Code, Cursor or Grok Build, enable the official **OpenAI Codex** extension (`openai.chatgpt`) and sign in. Codex Tabs uses the Codex client bundled for your system (x64 or ARM64). The interface is in English.

Use an up-to-date desktop editor with built-in SQLite support. Older macOS and Linux editors can use the system SQLite tool. Browser-only editors, remote workspaces and Codex running inside WSL use different environments and are outside the scope of this extension.

### Find and open a conversation

1. Click **Codex Tabs** in the status bar or expand **Codex History** in Explorer.
2. Select a chat to open it. If the same conversation is already open in the selected editor, the extension reuses its tab. To keep a file in view, right-click the chat and choose **Open to the Side**.
3. To find a chat by title, folder or ID, click the magnifying glass or press **Ctrl+Alt+Shift+H** (**⌘⌥⇧H** on Mac). The filter switches between the current project and all local projects.

Right-click a conversation to **Pin Chat**, **Unpin Chat** or **Copy Thread ID**. Pins and filters apply only to this workspace. Click **+** in **Codex History** to start a new conversation.

### Continue a Codex Desktop chat in Cursor

Keep the conversation open in Codex Desktop and select it in **Codex History**. When Codex Tabs detects that another window controls the conversation, it opens **Shared Chat**. You can also right-click the chat and choose **Open Shared Chat**. The blue flag shows the project path and thread ID. Check both before sending.

- **Send a message:** Press **Enter** or click **Send**. **⌘Enter** and **Ctrl+Enter** also send. **Shift+Enter** starts a new line. The **+** button in the composer inserts a file path as text, not an attachment.
- **Read earlier replies:** The tab starts with the latest 20 turns. **Load older messages** adds 20 at a time, up to 200. The conversation and queue refresh while the tab is visible. Use **Refresh messages** to check immediately or **Copy** to copy a code block.
- **Switch editors:** In a saved local chat, click the two arrows in the toolbar or **⇄ Shared Chat** in the status bar. Use **⇄ Codex** to return. Each tab keeps its own draft. Switching sends nothing. If another window controls the conversation, use that window for the official input.

After **Reload Window**, each Shared Chat tab uses its conversation ID to reload the current title and saved messages. Copy any unsent draft before reloading.

Shared Chat shows the last saved model, reasoning effort and permissions when available. Change them in the Codex window running the chat. Use that window for approvals, attachments and tools too.

**Before retrying a message:** A queue receipt confirms that Codex accepted the message, not that it finished processing it. A busy session picks up queued messages after its current turn. Closing the tab does not cancel them. If delivery is uncertain, check the chat and queue before sending again. Sending requires an active local Codex session and support for the experimental queue API. Otherwise, the chat may be read-only.

Shared Chat checks which local Codex process holds the conversation lock before sending. It uses Windows PowerShell and Restart Manager on Windows, the system lock table or `lsof` on Linux, and `lsof` on macOS. If that check is unavailable or restricted, you can still read replies. Send messages from the original Codex window in that case.

### Try native predictions

In **Shared Chat**, open the gear menu and enable **Codex predictions** for that tab. After a reply finishes, Codex can suggest a follow-up when the tab is active, the queue is empty and the input is blank. Press **Tab** to edit the suggestion or **Esc** to dismiss it. Neither action sends a message.

Predictions are off by default. If the bundled client does not implement `thread/prediction/request`, the control turns off. Reload the window after updating Codex to check again. Codex Tabs never starts a separate model for suggestions.

### Settings and privacy

Open **Codex History → … → Settings**.

- **Usage Mode:** Choose **manual** to check on click, **auto** to check at launch and normally every ten minutes in a focused window, or **hidden** to hide the indicator. In auto mode the next check may run sooner after a reset or a failed check. The official Codex client may contact its service for this check. It sends no chat message.
- **Weekly quota:** The status bar shows the remaining percentage and time until reset. `2d 5h` means two days and five hours. The countdown updates locally every minute. A gift icon shows how many reset credits Codex reports as available. Click the indicator to refresh and see details. Codex Tabs never redeems a credit. A dash means the percentage is unavailable.
- **Tab Titles:** Show names assigned by Codex. The extension stores temporary entries in `workbench.editor.customLabels.patterns`. Names may contain details from your prompts. Settings Sync, backups and other windows may retain them. Closing a tab removes its unchanged entry. After a crash, check for leftover labels. Leave this option off on shared machines.
- **Defaults:** The standard build uses manual quota checks and leaves tab titles off. The personal build enables automatic checks and tab titles. You can also hide project folder names and the history shortcut.

The history panel reads unarchived chats across accounts in one local Codex home. Filtering by project does not restrict access. Check the project and account before sending. Cloud-only chats, remote windows and subagents are not listed. See `PRIVACY.md` for details.

### Troubleshooting

- **Missing conversation:** Refresh **Codex History** and check `CODEX_HOME` and the installed Codex version. If you have a local thread ID, run **Codex Tabs: Open Chat by Thread ID** from the Command Palette.
- **Shared Chat stopped updating:** Click **Refresh messages**. For connection or queue errors, open **View → Output** and select **Codex Tabs**.
- **Unexpected title:** A new draft may not have a public thread ID yet. Multiple chats started in one folder can make the title ambiguous. Reopen the saved conversation from history to use its exact ID. Grok Build needs an ASCII letter or digit in custom labels, so some titles get a ` · Codex` suffix. VS Code may prefer the official editor title instead.

History and file tabs were tested in Grok Build 3.35.4 and VS Code 1.147.0 with Codex 26.51215.40051 on Apple silicon. Other Cursor and Codex versions may differ. Changes to Codex routes or the local index can affect compatibility.

---

## فارسی

<div dir="rtl" lang="fa">

با **Codex Tabs** گفت‌وگوهای کدکس را کنار فایل‌های پروژه باز کنید. می‌توانید در تاریخچه جست‌وجو کنید، گفت‌وگوهای پرکاربرد را بالای فهرست سنجاق کنید و سهمیه باقی‌مانده را در نوار وضعیت ببینید.

[دانلود ویدیوی معرفی به انگلیسی (۲۵ ثانیه، MP4)](https://raw.githubusercontent.com/saeidtf/grok-build-codex-tabs/ec32ebec03bca20ab0d4dd6d22e860dd816e22eb/media/codex-tabs-demo.mp4)

همین بسته را در **ویندوز، لینوکس یا مک** نصب کنید. یک پروژهٔ محلی مورد اعتماد را در VS Code، Cursor یا Grok Build باز کنید. افزونهٔ رسمی **OpenAI Codex** با شناسهٔ `openai.chatgpt` را فعال کنید و وارد حساب کدکس شوید. افزونه از برنامهٔ همراه کدکس متناسب با پردازندهٔ شما (x64 یا ARM64) استفاده می‌کند.

برای خواندن تاریخچه، از نسخهٔ به‌روز ویرایشگر دسکتاپ با پشتیبانی داخلی SQLite استفاده کنید. در مک و لینوکس، ویرایشگرهای قدیمی‌تر می‌توانند از SQLite سیستم استفاده کنند. این افزونه برای نسخهٔ مرورگری ویرایشگر، فضای کاری راه دور و اجرای کدکس در WSL طراحی نشده است.

### پیدا کردن و باز کردن گفت‌وگو

1. در نوار وضعیت روی **Codex Tabs** کلیک کنید یا در Explorer بخش **Codex History** را باز کنید.
2. روی نام گفت‌وگو کلیک کنید. اگر همان گفت‌وگو از قبل در ویرایشگر موردنظر باز باشد، همان تب فعال می‌شود. برای دیدن گفت‌وگو و فایل در کنار هم، روی نام گفت‌وگو راست‌کلیک کنید و **Open to the Side** را بزنید.
3. برای جست‌وجو در عنوان، نام پوشه یا شناسه، روی ذره‌بین کلیک کنید یا در ویندوز و لینوکس **Ctrl+Alt+Shift+H** و در مک **⌘⌥⇧H** را بزنید. با دکمه فیلتر می‌توانید فقط گفت‌وگوهای پروژه فعلی یا گفت‌وگوهای همه پروژه‌ها را ببینید.

با راست‌کلیک روی نام گفت‌وگو می‌توانید آن را سنجاق کنید (**Pin Chat**)، از حالت سنجاق‌شده دربیاورید (**Unpin Chat**) یا شناسه آن را کپی کنید (**Copy Thread ID**). سنجاق‌ها و فیلترها فقط برای همین فضای کاری ذخیره می‌شوند. برای شروع گفت‌وگوی تازه، در **Codex History** روی **+** بزنید.

### ادامه گفت‌وگوی Codex Desktop در Cursor

گفت‌وگو را در Codex Desktop باز نگه دارید و در **Codex History** روی نام آن کلیک کنید. اگر افزونه تشخیص دهد که پنجرهٔ دیگری گفت‌وگو را اجرا می‌کند، تب مشترک (**Shared Chat**) را باز می‌کند. برای باز کردن دستی این تب، روی نام گفت‌وگو راست‌کلیک کنید و **Open Shared Chat** را بزنید. پیش از ارسال پیام، روی پرچم آبی کلیک کنید و مسیر پروژه و شناسه گفت‌وگو را بررسی کنید.

- **ارسال پیام:** کلید **Enter** یا دکمه **Send** را بزنید. میان‌برهای **⌘Enter** و **Ctrl+Enter** هم پیام را می‌فرستند. برای رفتن به خط بعد **Shift+Enter** را بزنید. دکمه **+** در کادر پیام فقط مسیر فایل را به متن اضافه می‌کند و خود فایل را پیوست نمی‌کند.
- **خواندن پیام‌های قبلی:** ابتدا ۲۰ نوبت آخر را می‌بینید. با هر بار کلیک روی **Load older messages**، بیست نوبت دیگر به فهرست اضافه می‌شود. در مجموع می‌توانید تا ۲۰۰ نوبت را ببینید. تا وقتی تب در دید شماست، افزونه گفت‌وگو و صف پیام‌ها را به‌روز می‌کند. برای به‌روزرسانی فوری **Refresh messages** را بزنید. برای کپی کردن کد، روی **Copy** بالای آن کلیک کنید.
- **جابه‌جایی بین تب‌ها:** در تب رسمی یک گفت‌وگوی محلی ذخیره‌شده، روی فلش دوطرفه در نوار ابزار یا **⇄ Shared Chat** در نوار وضعیت کلیک کنید. برای برگشت **⇄ Codex** را بزنید. پیش‌نویس هر تب در همان تب می‌ماند و با جابه‌جایی پیامی فرستاده نمی‌شود. اگر گفت‌وگو در پنجره دیگری اجرا می‌شود، از کادر رسمی همان پنجره استفاده کنید.

بعد از **Reload Window**، هر تب مشترک با شناسهٔ همان گفت‌وگو، عنوان و پیام‌های ذخیره‌شده را دوباره می‌خواند. اگر پیش‌نویس ارسال‌نشده‌ای دارید، پیش از بارگذاری مجدد آن را کپی کنید.

اگر اطلاعات مدل، سطح استدلال و مجوزها ذخیره شده باشد، آخرین تنظیمات را در تب مشترک می‌بینید. برای تغییر این تنظیمات، تأیید درخواست‌ها، پیوست کردن فایل و کار با ابزارها به پنجره‌ای برگردید که گفت‌وگو در آن اجرا می‌شود.

**پیش از ارسال دوباره:** رسید صف فقط نشان می‌دهد که کدکس پیام را پذیرفته است. اگر کدکس مشغول باشد، پس از پایان کار فعلی به پیام‌های صف می‌رسد. بستن تب، پیام‌های صف را لغو نمی‌کند. اگر مطمئن نیستید پیام رسیده است، پیش از ارسال دوباره، گفت‌وگو و صف را بررسی کنید. برای ارسال پیام باید گفت‌وگو در کدکس فعال باشد و نسخه نصب‌شده از قابلیت آزمایشی صف پشتیبانی کند. در غیر این صورت ممکن است تب فقط خواندنی باشد.

برای تشخیص پنجرهٔ فعال و ارسال پیام، افزونه بررسی می‌کند کدام برنامهٔ کدکس قفل گفت‌وگو را در اختیار دارد. در ویندوز از PowerShell و Restart Manager، در لینوکس از فهرست قفل‌های سیستم یا `lsof` و در مک از `lsof` استفاده می‌کند. اگر بررسی ممکن نباشد، تب مشترک فقط خواندنی است. در این حالت پیام را از پنجرهٔ اصلی کدکس بفرستید.

### پیشنهاد پیام بعدی

در تب مشترک، منوی چرخ‌دنده را باز کنید و **Codex predictions** را برای همان تب روشن کنید. پس از پایان پاسخ، اگر تب فعال باشد و صف و کادر پیام خالی باشند، ممکن است کدکس پیام بعدی را پیشنهاد کند. برای ویرایش پیشنهاد **Tab** و برای رد کردن آن **Esc** را بزنید. هیچ‌کدام از این دو کلید پیام را نمی‌فرستد.

این قابلیت به‌طور پیش‌فرض خاموش است. اگر نسخه کدکس از `thread/prediction/request` پشتیبانی نکند، این گزینه غیرفعال می‌شود. پس از به‌روزرسانی کدکس، پنجره ویرایشگر را دوباره بارگذاری کنید تا افزونه پشتیبانی از این قابلیت را بررسی کند. افزونه برای پیشنهاد پیام، مدل جداگانه‌ای اجرا نمی‌کند.

### تنظیمات و حریم خصوصی

در منوی سه‌نقطه **Codex History** روی **Settings** کلیک کنید.

- **بررسی سهمیه (Usage Mode):** در حالت **manual** با کلیک روی نشانگر، سهمیه را بررسی می‌کنید. در حالت **auto** افزونه هنگام شروع و سپس هر ده دقیقه در پنجره فعال سهمیه را بررسی می‌کند. بعد از بازنشانی سهمیه یا خطا در دریافت اطلاعات، ممکن است بررسی بعدی زودتر انجام شود. حالت **hidden** نشانگر را پنهان می‌کند. کدکس ممکن است برای بررسی سهمیه به شبکه وصل شود، اما پیامی به مدل نمی‌فرستد.
- **سهمیه هفتگی:** نوار وضعیت درصد باقی‌مانده و زمان تا بازنشانی را نشان می‌دهد. مثلا `2d 5h` یعنی ۲ روز و ۵ ساعت مانده است. شمارش معکوس هر دقیقه بدون اتصال به شبکه به‌روز می‌شود. اگر کدکس اعتبار بازنشانی در اختیارتان بگذارد، تعداد اعتبارها را کنار آیکون هدیه می‌بینید. با کلیک روی نشانگر، اطلاعات تازه و جزئیات را می‌بینید. افزونه هیچ اعتباری مصرف نمی‌کند. خط تیره یعنی درصد باقی‌مانده در دسترس نیست.
- **عنوان تب‌ها (Tab Titles):** با روشن کردن این گزینه، افزونه نام‌هایی را که کدکس برای گفت‌وگوها انتخاب کرده است، موقتاً در تنظیمات کاربر در `workbench.editor.customLabels.patterns` می‌نویسد. این نام‌ها ممکن است بخشی از متن درخواست شما را نشان دهند و در پنجره‌های دیگر، نسخه پشتیبان یا تنظیمات همگام‌شده باقی بمانند. وقتی تب را می‌بندید، افزونه برچسبی را که خودش ساخته و تغییر نکرده است حذف می‌کند. پس از بسته شدن ناگهانی برنامه، برچسب‌های باقی‌مانده را بررسی کنید. در رایانه مشترک این گزینه را خاموش بگذارید.
- **تنظیمات پیش‌فرض:** در نسخه عمومی، بررسی سهمیه دستی و نام‌گذاری تب‌ها خاموش است. در نسخه شخصی، بررسی خودکار سهمیه و نام‌گذاری تب‌ها روشن است. می‌توانید نام پوشه‌ها و میان‌بر تاریخچه را هم پنهان کنید.

تاریخچه شامل گفت‌وگوهای بایگانی‌نشده همه حساب‌ها در پوشه محلی کدکس است. فیلتر پروژه فقط فهرست را تغییر می‌دهد و دسترسی را محدود نمی‌کند. پیش از ارسال پیام، حساب و پروژه را بررسی کنید. گفت‌وگوهای صرفاً ابری، پنجره‌های راه دور و عامل‌های فرعی در فهرست نمی‌آیند. جزئیات حریم خصوصی را در `PRIVACY.md` بخوانید.

### رفع مشکل

- **گفت‌وگو را پیدا نمی‌کنید؟** فهرست **Codex History** را به‌روز کنید و مسیر `CODEX_HOME` و نسخه کدکس را بررسی کنید. اگر شناسه محلی گفت‌وگو را دارید، از پالت فرمان **Codex Tabs: Open Chat by Thread ID** را اجرا کنید.
- **پیام‌ها به‌روز نمی‌شوند؟** روی **Refresh messages** کلیک کنید. برای دیدن خطاهای اتصال یا صف، از منوی **View** بخش **Output** را باز کنید و **Codex Tabs** را انتخاب کنید.
- **عنوان تب درست نیست؟** گاهی شناسه پیش‌نویس تازه هنوز در دسترس نیست. اگر در یک پوشه چند گفت‌وگو را هم‌زمان شروع کنید، ممکن است افزونه عنوان را اشتباه تشخیص دهد. گفت‌وگوی ذخیره‌شده را از تاریخچه باز کنید تا افزونه از شناسه دقیق آن استفاده کند. در Grok Build به عنوان‌هایی که حرف یا رقم انگلیسی ندارند، پسوند « · Codex» اضافه می‌شود. در VS Code ممکن است عنوان رسمی کدکس اولویت داشته باشد.

نمایش تاریخچه و باز ماندن تب فایل‌ها در Grok Build 3.35.4 و VS Code 1.147.0 با Codex 26.51215.40051 روی Apple silicon آزمایش شده است. رفتار افزونه در نسخه‌های دیگر Cursor و کدکس ممکن است متفاوت باشد. تغییر مسیرهای داخلی یا ساختار فهرست محلی کدکس هم می‌تواند بر سازگاری اثر بگذارد.

</div>

---

By Saeed Taherifard · MIT License. This independent project is unaffiliated with OpenAI, Microsoft, Cursor and xAI. Product names identify compatible software.
