<p align="center"><img src="assets/icon.png" width="96" alt="Mailstorm icon"></p>
<h1 align="center">Mailstorm</h1>
<p align="center"><b>Calm the storm in your inbox.</b><br>A free Gmail cleaner for Windows and Android. It sorts your inbox and moves clutter to Trash every day.<br>Created by <b>Keshav Rathi</b>.</p>

<p align="center">
  <a href="https://github.com/rathikeshav92-afk/mailstorm/releases/latest/download/Mailstorm.exe"><b>Download for Windows</b></a> ·
  <a href="https://github.com/rathikeshav92-afk/mailstorm/releases/latest/download/Mailstorm.apk"><b>Download for Android</b></a> ·
  <a href="https://rathikeshav92-afk.github.io/mailstorm/">Home page</a> ·
  <a href="https://rathikeshav92-afk.github.io/mailstorm/privacy.html">Privacy policy</a>
</p>

[![Mailstorm scanning a made-up inbox: emails gather into a tornado, sort into seven kinds, and 462 of them move to Trash](docs/screenshots/storm.webp)](https://rathikeshav92-afk.github.io/mailstorm/)

Sale offers, food receipts, old OTP codes and reminders pile up until the mail you need is hard to find. Mailstorm scans your Gmail, sorts the clutter by kind, and shows you what can go. You check it, press one button, and it moves to Trash. After that, Mailstorm can do it for you every day.

**Not ready to connect your Gmail?** Press **Try the demo** in the app to see it work on a made-up inbox.

## What it does

- **Sorts mail into seven kinds:** promotions, food orders, shopping orders, OTP codes, reminders, spam and older mail. Older mail means anything you received more than 90 days ago. You can change or switch off that limit.
- **Shows you first.** You review the first cleanup before anything moves, and can keep any single email or whole group.
- **Cleans every day,** once you turn it on.
- **Can be undone.** Cleanups go to Gmail's Trash, and History can bring them back for 29 days.
- **Leaves what matters.** Starred mail, tagged mail (except spam) and mail you sent stay where they are.
- **Labels mail for you.** Make a tag such as *Bank* or *College*, and matching mail gets that label in Gmail.
- **Handles several inboxes.** Connect more than one Gmail and switch between them, or see all of them together.
- **Works on your device.** Mailstorm has no server, adverts or tracking.

## Screenshots

These show the built-in demo, with made-up emails.

| Check what is about to go | Choose how long each kind stays |
|---|---|
| ![Review screen listing emails by kind, with a Keep button on each](docs/screenshots/review.jpg) | ![Rules screen with a number of days and a switch for each kind of mail](docs/screenshots/rules.jpg) |
| **Keep important mail with tags** | **Undo any cleanup for 29 days** |
| ![Tags screen with Bank and Travel tags](docs/screenshots/tags.jpg) | ![History screen with an Undo link beside a cleanup](docs/screenshots/history.jpg) |

### On your phone

<p align="center">
  <img src="docs/screenshots/phone-result.jpg" width="24%" alt="Phone: 462 emails can go">
  <img src="docs/screenshots/phone-review.jpg" width="24%" alt="Phone: review screen">
  <img src="docs/screenshots/phone-tags.jpg" width="24%" alt="Phone: tags screen">
  <img src="docs/screenshots/phone-rules.jpg" width="24%" alt="Phone: rules screen">
</p>

## Install

- **Windows:** download [`Mailstorm.exe`](https://github.com/rathikeshav92-afk/mailstorm/releases/latest/download/Mailstorm.exe) and open it. Windows may show a blue warning because the installer is not signed. Choose **More info**, then **Run anyway**.
- **Android 8 or later:** download [`Mailstorm.apk`](https://github.com/rathikeshav92-afk/mailstorm/releases/latest/download/Mailstorm.apk) and open it. Android may ask you to allow installs from your browser.

## Connect your Gmail

1. Press **Connect Gmail**. Your browser opens Google's sign-in page.
2. Choose your Gmail account.
3. Google may warn that it has not verified Mailstorm. Choose **Advanced**, then **Go to Mailstorm**, if you trust it.
4. Tick the Gmail box and press **Continue**.

Mailstorm asks for one permission: to read, label and trash your mail. See the [privacy policy](https://rathikeshav92-afk.github.io/mailstorm/privacy.html). Your mail and sign-in stay on your device, and Mailstorm has no server. You can remove its access at any time in your [Google Account](https://myaccount.google.com/connections). Until Google verifies the app, at most 100 people in total can connect.

## When mail goes to Trash

| Mail | Goes to Trash |
|---|---|
| Promotions, spam, food orders | at every cleanup |
| OTP codes, reminders | after 7 days |
| Shopping orders | after 30 days |
| Everything else you received | after 90 days |

Starred mail, and any conversation with a starred message, is never touched. Mail you sent is never touched. All timings can be changed in Rules.

## Tags

In Tags, name a tag and give it one or more terms. Every received email containing a term gets that label in Gmail, from the first email on, and new mail is tagged at each scan or daily cleanup. Tagged emails are never cleaned, except spam. Removing a tag leaves its label in Gmail.

## Good to know

- Google lets an app read about 270 emails a minute from one Gmail (6,000 units a minute, 20 per email), and `Pace` in `main/gmail.js` keeps to that. A first scan with 3,000 recent emails takes about 12 minutes. Progress is saved as it goes, so a stopped or failed scan carries on, and later scans only read new mail.
- A scan sorts the last 90 days one email at a time. Everything received before that, back to the day the account was created, goes to Trash as Older mail unless it is starred.
- Your first cleanup is always reviewed by you. Daily cleaning can be turned on after that.
- Nothing is deleted directly. Gmail empties Trash after 30 days, and History can undo a cleanup for 29.
- Each device keeps its own rules, tags and history.
- On a phone, daily cleaning runs when the app is open.
- On a PC, daily cleaning needs Mailstorm running in the tray. Turn on **Start with Windows** in Rules. Missed days are caught up.
- Sorting uses a small trained model plus fixed rules, both on your device. No mail is sent to any other service.
- Switch inboxes from the menu at the top right.
- The model was trained on made-up emails. On made-up emails with wording it had never seen, it sorted 98.2% correctly, so check Review now and then.

## Help

Write to [mailstorm-app-support@googlegroups.com](mailto:mailstorm-app-support@googlegroups.com), or [open an issue](https://github.com/rathikeshav92-afk/mailstorm/issues). Issues are public, so leave out email addresses and private mail.

## Development

    npm install
    npm run demo    # made-up inbox
    npm start       # real app
    npm test
    npm run dist    # installer in release/
    node training/train.js --test   # score on unseen wording
    node training/train.js --final  # retrain the shipped model

### Phone app

`npm run phone` builds `release/Mailstorm.apk` for Android 8 and later. It runs the same screens and the same core (`main/core.js`) as the PC app; `mobile/phone.js` and `mobile/android/java` cover storage, network and browser sign-in. `npx electron scripts/phone.js <folder>` tests the phone screens on this PC.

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
