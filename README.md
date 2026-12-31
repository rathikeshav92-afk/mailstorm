# Mailstorm

Sorts your Gmail and moves clutter to Trash every day, on Windows and Android. Created by **Keshav Rathi**.

**[Download Mailstorm](../../releases/latest)**: `Mailstorm.exe` for Windows, `Mailstorm.apk` for Android 8 and later. Windows may show a blue warning because the installer is not signed. Choose **More info**, then **Run anyway**.

| Mail | Goes to Trash |
|---|---|
| Promotions, spam, food orders | at every cleanup |
| OTP codes, reminders | after 7 days |
| Shopping orders | after 30 days |
| Everything else you received | after 90 days |

Starred mail, and any conversation with a starred message, is never touched. Mail you sent is never touched. All timings can be changed in Rules.

## Phone app

`npm run phone` builds `release/Mailstorm.apk` for Android 8 and later. It runs the same screens and the same core (`main/core.js`) as the PC app; `mobile/phone.js` and `mobile/android/java` cover storage, network and browser sign-in. Each device keeps its own rules, tags and history. Daily cleaning on the phone runs when the app is open. `npx electron scripts/phone.js <folder>` tests the phone screens on this PC.

## Tags

In Tags, name a tag and give it one or more terms. Every received email containing a term gets that label in Gmail, from the first email on, and new mail is tagged at each scan or daily cleanup. Tagged emails are never cleaned, except spam. Removing a tag leaves its label in Gmail.

## Connect your Gmail

1. Press **Connect Gmail**. Your browser opens Google's sign-in page.
2. Choose your Gmail account.
3. Google may warn that it has not verified Mailstorm. Choose **Advanced**, then **Go to Mailstorm**, if you trust it.
4. Tick the Gmail box and press **Continue**.

Mailstorm asks for one permission: to read, label and trash your mail. See the [privacy policy](https://rathikeshav92-afk.github.io/mailstorm/privacy.html). Your mail and sign-in stay on your device, and Mailstorm has no server. You can remove its access at any time in your [Google Account](https://myaccount.google.com/connections). Until Google verifies the app, at most 100 people in total can connect.

## Good to know

- Google lets an app read about 270 emails a minute from one Gmail (6,000 units a minute, 20 per email), and `Pace` in `main/gmail.js` keeps to that. A first scan with 3,000 recent emails takes about 12 minutes. Progress is saved as it goes, so a stopped or failed scan carries on, and later scans only read new mail.
- A scan sorts the last 90 days one email at a time. Everything received before that, back to the day the account was created, goes to Trash as Older mail unless it is starred.
- Your first cleanup is always reviewed by you. Daily cleaning can be turned on after that.
- Nothing is deleted directly. Gmail empties Trash after 30 days, and History can undo a cleanup for 29.
- Daily cleaning needs Mailstorm running in the tray. Turn on **Start with Windows** in Rules. Missed days are caught up.
- Sorting uses a small trained model plus fixed rules, both on this PC. No mail is sent to any other service.
- Switch inboxes from the menu at the top right.
- The model was trained on made-up emails. On made-up emails with wording it had never seen, it sorted 98.2% correctly, so check Review now and then.

## Development

    npm install
    npm run demo    # made-up inbox
    npm start       # real app
    npm test
    npm run dist    # installer in release/
    node training/train.js --test   # score on unseen wording
    node training/train.js --final  # retrain the shipped model

### Using your own Google key

The Google key is not in this repository, so an app built from source asks for one.

1. Open [Google Cloud](https://console.cloud.google.com/apis/library/gmail.googleapis.com), sign in with the Gmail you want to clean, create a project, and press **Enable** on the Gmail API.
2. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview), press **Get started**, name the app Mailstorm, and choose **External**.
3. Under [Audience](https://console.cloud.google.com/auth/audience), add your own Gmail address under **Test users**. In testing mode, Google asks you to connect again every 7 days. **Publish app** removes that limit, but Google may first ask for a home page and privacy policy link on the Branding page.
4. Under [Clients](https://console.cloud.google.com/auth/clients), create a client of type **Desktop app** and download the JSON file straight away.
5. In Mailstorm, press **Connect Gmail**, then **Choose key file**. To build it into an installer instead, run `npm run phone -- <file>` once, then `npm run dist`.

Keep the JSON file private. Mailstorm stores its own copy encrypted.

## Credits

Created by **Keshav Rathi**.
