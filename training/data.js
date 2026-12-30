// Synthetic emails. Each split has its own wording and its own brands, so scores on
// "dev" and "test" measure unseen emails and not memory. One template per line: subject | preview.
const T = {};
const add = (cat, split, text) => { ((T[cat] ??= {})[split] ??= []).push(...text.trim().split('\n').map(l => { const [s, b = ''] = l.split(' | '); return { s: s.trim(), b: b.trim() }; })); };

add('promo', 'train', `
{pct}% off everything this weekend | Shop now before it is gone
Flat ₹{amt} off on your first purchase | Use code {word}{n} at checkout
The big {fest} sale is live | Deals on electronics, fashion and more
New arrivals you will love | Explore the latest collection
Last chance: {pct}% off ends tonight | Do not miss out on these prices
Up to {pct}% off on {item} | Limited period offer, terms apply
Buy 1 get 1 free on all {item} | Only this week in stores and online
Your exclusive coupon is inside | Save {pct}% on your next purchase
{name}, we picked these for you | Trending styles at the best prices
Hungry? Get {pct}% off tonight | Order now and use code {word}{n}
Get ₹{amt} cashback on your next recharge | Offer valid till {date}
Free delivery all week long | No minimum order, just for you
Upgrade to premium at half the price | Start your free trial today
We miss you, here is {pct}% off | Come back and save on your favourites
Pre-approved personal loan up to ₹{amt},000 | Apply now, minimal documents
Get a lifetime free credit card | Earn rewards on every spend, apply today
Flights starting at ₹{amt} | Book now and fly later, sale ends {date}
Earn double points this month | Members only offer
Your cart misses you, take {pct}% off | Complete your purchase and save
Early access starts now | Be the first to shop the sale
Weekend deals are here | Handpicked offers on top brands
Learn a new skill from ₹{amt} | Courses on sale for a limited time
The price just dropped on {item} | Grab it before stock runs out
Win a trip to {city} | Shop for ₹{amt} to enter the contest
Refer a friend and earn ₹{amt} | Invite now and get rewarded
Your next order is on us, almost | Take {pct}% off with this voucher
Introducing the all new {item} | Now available, order yours today
Season finale: everything must go | Clearance prices on all categories
Reminder: {pct}% off ends at midnight | Final hours to save
Only a few hours left to save | Prices go back up tomorrow
Aaj ka offer: {pct}% ki chhoot | Abhi khareedein
Treat yourself this {fest} | Gifts for everyone, from ₹{amt}
Your wishlist is on sale | Items you saved are now cheaper
Get your dream home in {city} | Launch offer, book a site visit today
Invest in the new fund offer today | NFO open now, start with ₹{amt}
Double data on every plan | Recharge today to enjoy the offer
Top 10 picks under ₹{amt} | Budget friendly finds for you
Hotels in {city} from ₹{amt} a night | Unlock member prices
Don't forget your {pct}% discount | Your code is waiting
This order could be free | Spin the wheel and win`);
add('promo', 'dev', `
Mega {fest} bonanza: save up to {pct}% | Hurry, stocks are limited
A little gift from us: ₹{amt} voucher | Redeem on any purchase
Style refresh from ₹{amt} | See what is new in store
Your loan offer of ₹{amt},000 is waiting | Get instant approval
{pct}% extra off for app users | Download and shop now
Craving pizza? Two for the price of one | Tonight only
Final call for the summer sale | Everything reduced
Try our pro plan free for 30 days | Cancel anytime`);
add('promo', 'test', `
Midnight madness: prices slashed by {pct}% | Shop till you drop
Unwrap savings on {item} this {fest} | Offers across the store
Grab ₹{amt} off before Sunday | Voucher applied automatically at checkout
Lunch at half price? Yes please | Use code {word}{n} on the app
Your VIP pass to the clearance event | Extra {pct}% off sale prices
Fresh drops: the winter collection | Shop the new looks
Get a credit card with zero annual fee | Apply in 2 minutes and earn rewards
Escape to {city} for less | Holiday packages on sale
Stock up and save on {item} | Bundle deals all week
Hurry, your {pct}% coupon expires tonight | Shop now
Go annual and save {pct}% | Upgrade your plan today
Best sellers are back in stock | Get yours at a special price`);

add('food', 'train', `
Your {food} order from {rest} | Thank you for ordering, your food is being prepared
Your {food} order was delivered | Enjoy your meal from {rest}
Order confirmed: {rest} | Your food will arrive in {n} minutes
Your order from {rest} is on the way | Delivery partner {name} has picked up your food
Your {food} order summary | {n} items from {rest}, total ₹{amt}
{food} order #{long} placed | {rest} is preparing your order
Thanks for ordering from {rest} | Bill total ₹{amt}, paid by UPI
Your groceries have arrived | {food} delivered {n} items in 11 minutes
Order delivered: {n} items | Your {food} grocery order is complete
Your {food} order has been cancelled | Refund of ₹{amt} for {rest} is initiated
Rate your meal from {rest} | How was the food in your last {food} order?
Invoice for your {food} order | Restaurant: {rest}, amount ₹{amt}
Your pizza is in the oven | Order {long} confirmed, tracking inside
Payment received for your {food} order | ₹{amt} paid to {rest}
Delivery update for your {food} order | Your rider is nearby
Table order receipt from {rest} | Items: biryani, naan. Total ₹{amt}
How was your order from {rest}? | Tap to rate the food and delivery
Your {food} bill | Food total ₹{amt}, delivery fee ₹{n}`);
add('food', 'dev', `
{rest} has accepted your order | Your meal will reach you shortly
Receipt: your {food} meal | Paid ₹{amt} to {rest}
Your {food} rider has arrived | Please collect your food
{food}: order successfully placed | {rest}, {n} items`);
add('food', 'test', `
{rest} is cooking your meal | {food} order {long}, arriving soon
Yum! Your {food} delivery is complete | Hope you liked the food from {rest}
We received your {food} order | {n} dishes from {rest}, ₹{amt}
Your {food} receipt | {rest}, food and delivery total ₹{amt}
Your {food} basket has been delivered | Milk, bread and {n} more items
Refund update for your {food} order | ₹{amt} for {rest} is on its way back
Tell us about your meal | Rate {rest} from your last {food} order
Out for delivery: your {food} order | {name} is bringing your food`);

add('shopping', 'train', `
Your order has been placed | Order {long}, {item}, arriving {date}
Order confirmed #{long} | We will let you know when it ships
Shipped: {item} | Your package is on its way, track it here
Your package was delivered | {item} was left with the security desk
Out for delivery: {item} | Arriving today before 9 pm
Thank you for your purchase | Order total ₹{amt}, ships in 2 days
Ordered: "{item}" | Expected delivery {date}
Your shipment is delayed | New delivery date for {item} is {date}
Dispatched: your order {long} | Tracking number {long}
Your return has been approved | Pickup of {item} is scheduled for {date}
Refund processed for order {long} | ₹{amt} will reach your bank in 5 days
Your order {long} has been cancelled | You will not be charged for {item}
Delivery attempted for your parcel | We will try again tomorrow
Order received, thanks {name} | We are packing your {item}
Your {item} has shipped | Carrier: Delhivery, tracking {long}
Invoice for order {long} | {item}, amount ₹{amt}
How was your delivery? | Rate your recent purchase of {item}
Your exchange is confirmed | Replacement {item} ships {date}
Arriving tomorrow: {item} | Track your package
Package update: reached {city} hub | Your parcel {long} is moving
Your order is packed and ready to ship | {item} and 1 more item
Review your purchase: {item} | Share your experience with other customers
We could not deliver your package | Update your address for order {long}
Pre-order confirmed: {item} | Releases on {date}`);
add('shopping', 'dev', `
Good news, your {item} is on the way | Track parcel {long}
We have got your order | {item}, order number {long}
Your parcel has been handed to the courier | Expected {date}
Return received for {item} | Refund of ₹{amt} is being issued
Delivered: {item} | Order {long} is complete`);
add('shopping', 'test', `
Your {item} just left our warehouse | Follow the parcel with {long}
Purchase complete, order {long} | We will email you once {item} ships
Your courier arrives today | Keep the delivery code ready for {item}
Signed, sealed, delivered: {item} | Your order {long} has arrived
Order update: {item} now arriving {date} | Sorry for the wait
We have started your refund for {item} | ₹{amt} back to your card
Your replacement {item} has been dispatched | Order {long}
Thanks for shopping with us, {name} | Order {long}, total ₹{amt}
Pickup scheduled for your return | Keep {item} packed on {date}
Tracking details for order {long} | {item} is in transit`);

add('otp', 'train', `
OTP for your transaction | {code} is your OTP for ₹{amt} at {shop}. Do not share it
Your verification code | Enter {code} to continue
{code} is your {svc} code | It expires in 10 minutes
One time password for login | Your OTP is {code}, valid for 5 minutes
Verify your email address | Use the code {code} to finish signing up
Your login code for {svc} | Code: {code}
Two-factor authentication code | Use {code} to sign in to {svc}
Confirm your sign in | Enter this code: {code}
{svc} security code | Your security code is {code}
Password reset code | {code} is your code to reset the password
Complete your registration | Your one time PIN is {code}
Use {code} to verify your account | Never share this code with anyone
OTP to confirm your Aadhaar request | OTP is {code}, valid for 10 minutes
Your temporary sign in link | Tap to sign in to {svc}, link expires in 15 minutes
Sign in to {svc} | Click the magic link below, it works only once
Confirm it is you | We sent this code because you tried to log in: {code}
Your access code | {code} will expire soon
Email verification | Please verify your email for {svc} with {code}
Delivery OTP | Share {code} with the delivery agent for your package
Apka OTP hai {code} | Kisi ke saath share na karein`);
add('otp', 'dev', `
Here is your sign-in code | {code}, valid for 10 minutes
{svc} verification: {code} | Do not forward this email
Finish signing in to {svc} | Your code is {code}
Transaction OTP | Use {code} to approve payment of ₹{amt}`);
add('otp', 'test', `
Your {svc} passcode is {code} | It can be used once
Almost there, confirm your email | Type {code} in the app
Login attempt: enter {code} | If this was not you, ignore this email
Authorise your payment with this code | {code} for ₹{amt}, valid for 3 minutes
Your one-time login link for {svc} | This link expires in 10 minutes
Authentication code | {code} is needed to continue
Reset your password with code {code} | Valid for 15 minutes
Activate your {svc} account | Enter code {code} to verify`);

add('reminder', 'train', `
Reminder: your bill is due on {date} | Amount ₹{amt}, pay now to avoid late fees
Your electricity bill is due tomorrow | Pay ₹{amt} before {date}
Upcoming appointment on {date} | Dr {name}, 5 pm
Reminder: meeting with {name} at 4 pm | Google Meet link inside
Your {svc} plan renews in 3 days | ₹{amt} will be charged on {date}
Credit card payment due in 2 days | Minimum due ₹{amt}
Don't forget: class starts in 1 hour | Join from the link
Your subscription expires soon | Renew {svc} before {date}
Event tomorrow: {city} tech meetup | Doors open at 10 am
Payment reminder for invoice {long} | ₹{amt} is still unpaid
Your domain expires in 7 days | Renew now to keep it
Insurance premium due on {date} | Policy {long}, amount ₹{amt}
Your webinar starts in 30 minutes | Join now
Friendly reminder: assignment due Friday | Submit before 11.59 pm
Recharge due: your pack ends tomorrow | Validity ends on {date}
Upcoming renewal of {svc} | Your card will be charged ₹{amt}
EMI of ₹{amt} due on {date} | Keep enough balance in your account
Library book due {date} | Return or renew online
Your driving licence is about to expire | Renew before {date}
Notification: {name}'s birthday tomorrow | From your calendar
Your free trial ends in 2 days | You will be charged ₹{amt} after {date}
Vaccination due for {name} | Book a slot this week
Action needed: complete your KYC by {date} | Pending since last week
Bill due soon: broadband | ₹{amt} by {date}`);
add('reminder', 'dev', `
Your phone bill of ₹{amt} is due | Last date {date}
Starting soon: live class with {name} | Join in 10 minutes
Heads up, {svc} renews tomorrow | ₹{amt} will be debited
Appointment reminder | See you on {date} at 11 am
Overdue: gas bill | Please pay ₹{amt} at the earliest`);
add('reminder', 'test', `
Gentle nudge: rent is due on {date} | ₹{amt} pending
Tomorrow: dentist visit at 6 pm | Reply to reschedule
{svc} will auto-renew on {date} | You will be billed ₹{amt}
Your call with {name} begins in 15 minutes | Join link inside
Late fee applies after {date} | Pay your water bill of ₹{amt}
Your passport appointment is coming up | {date}, 9.30 am, {city}
Two days left to pay your card bill | Total due ₹{amt}
Your membership ends on {date} | Renew to keep access
Reminder to submit your form by {date} | It takes 5 minutes
Your calendar: parent teacher meeting tomorrow | 10 am at school`);

add('keep', 'train', `
Your account statement is ready | Statement for account ending {n}, password protected
Security alert: new sign-in | A new device signed in to your account in {city}
Your booking is confirmed: {city} to Delhi | PNR {long}, seat 24, departs {date}
₹{amt} debited from your account | UPI payment to {shop}. Not you? Call us
₹{amt} credited to your account | Salary for the month
Your application was received | Thank you for applying to the role of analyst
Interview invitation | We would like to meet you on {date}
Offer letter from {shop} | Please find your employment offer attached
Your password was changed | If this was not you, secure your account
Income tax return filed successfully | Acknowledgement number {long}
Form 16 for the financial year | Attached, password is your PAN
Your exam result is available | Check your marks on the portal
Admit card available for download | Exam on {date} at {city}
Your health report is ready | Download from the patient portal
Policy document for your insurance | Policy number {long} attached
Changes to our terms of service | These changes take effect on {date}
{name} commented on your post | See the comment
{name} sent you a connection request | View profile
You appeared in {n} searches this week | See who is looking
New message from {name} | Reply on the app
[{svc}] Build failed on main | View the workflow run
[{svc}] Pull request {n} opened by {name} | Please review
Invoice {long} from your landlord | Rent receipt attached
Hotel reservation confirmed in {city} | Check in {date}, booking {long}
Your ticket has been updated | Support case {long}: we replied
Fee receipt from your school | Received ₹{amt} for term 2
Circular: holiday on {date} | Dear parents, the school will remain closed
Order executed: bought {n} shares | Contract note attached
Contract note for {date} | Trades on your demat account
Mutual fund purchase processed | {n} units allotted, folio {long}
Weekly digest from {svc} | Top stories you may have missed
Welcome to {svc} | Here is how to get started
Your data export is ready | Download within 7 days
Court order copy | Case {long}, next hearing {date}
Purchase order {long} from {shop} | Please confirm supply terms
Shared document: project plan | {name} shared a file with you
Minutes of the meeting | Notes from {date} attached
Warranty registered for {item} | Keep this email as proof
Never share your OTP with anyone | Safety tips from your bank
How to spot fake sale messages | Security advice from your bank
Your train ticket: PNR {long} | {city}, coach B2, {date}
Donation receipt | Thank you for giving ₹{amt}, 80G certificate attached
Suspicious transaction blocked | We stopped a payment of ₹{amt}
Your visa application status | Decision has been made, collect passport
Loan statement and repayment schedule | Loan account {long}
Beneficiary added to your account | {name} was added on {date}
Two-step verification turned on | Your account is now more secure
Scholarship results announced | You have been selected`);
add('keep', 'dev', `
E-statement for your savings account | Account ending {n}
Your flight to {city} is booked | Booking reference {long}
You have been shortlisted | Next round details for the analyst role
Unusual activity on your account | Please review recent sign-ins
UPI transaction of ₹{amt} successful | Paid to {name}
Your lab results | View the report online
{name} mentioned you in a comment | Open the thread
Marksheet available | Semester results declared
Notice from the housing society | Water supply will be off on {date}
Trade confirmation | {n} shares sold on {date}`);
add('keep', 'test', `
Monthly bank statement attached | Account ending {n}, open with your PAN
Did you just sign in from {city}? | New login on a Windows device
E-ticket for your journey to {city} | Boarding at 7 am, PNR {long}
We are pleased to offer you the position | Joining date {date}
Your card was used for ₹{amt} | Transaction at {shop}
Term exam timetable | Exams begin on {date}
Your medical reports from the hospital | Blood test attached
{name} accepted your invitation | Say hello
Your tax refund has been approved | Assessment year update, reference {long}
Recovery phone number changed | Was this you?
Agreement signed by all parties | Final copy of the rental agreement
Dividend credited: ₹{amt} | For {n} shares held on {date}
[{svc}] New issue assigned to you | Issue {n}: login page crash
Your complaint {long} has been resolved | Tell us if you need more help
Transcript request approved | University records office
Stay in {city} confirmed | Reservation {long}, 2 nights from {date}
Updated privacy policy | What changes on {date}
Insurance claim {long} settled | ₹{amt} transferred to your bank`);

add('promo', 'train', `
Start your free trial of {svc} | Free for one month, cancel whenever you like
Try premium free for 14 days | No card needed, cancel anytime
Two pizzas for the price of one | Offer valid tonight
Extra savings for app users | Download the app and get {pct}% off
Gift voucher worth ₹{amt} just for you | Redeem before {date}
Special price on {item} | Buy today, limited stock
The clearance event is on | Reduced prices on every shelf
Save big when you switch to the yearly plan | {pct}% lower price
Zero fee credit card offer | Apply online and earn rewards
Holiday packages from ₹{amt} | Travel deals for the season
Restocked: customer favourites | Shop best selling {item}
Combo offer on {item} | Buy more, save more
Join our loyalty club | Members get offers every week
Hurry, coupon expires today | {pct}% off your bill
A treat for the weekend | Desserts at half price on the app`);
add('food', 'train', `
{rest} accepted your order | Your meal is being cooked
Your meal is on its way | {food} rider {name} is five minutes away
Rider has arrived with your food | Please meet the delivery partner
{food} receipt | {n} dishes from {rest}, paid ₹{amt}
Order placed successfully on {food} | {rest}, {n} items
Refund for your {food} order | ₹{amt} returned for missing items
Did you enjoy your food? | Rate your {food} delivery from {rest}
Your basket is delivered | {food}: milk, eggs and vegetables
Your {food} order is arriving | Food from {rest} is out for delivery
{food} order received | We have sent your order to {rest}`);
add('shopping', 'train', `
Good news, your order has shipped | {item} is on the way
Your {item} is on the way | Parcel {long}, track it any time
{item} is on its way to you | Track the parcel
We have your order | Order number {long}, {item}
We received your return | Refund for {item} is being issued to your account
Return picked up: {item} | Refund of ₹{amt} starts after a quality check
Return complete | ₹{amt} refunded for {item}
Your refund has been issued | {item}, order {long}
Parcel handed over to the courier | Tracking {long}
Delivered: your {item} | Order complete
Your order has left the warehouse | Courier will deliver {item} by {date}
Your courier is arriving today | Parcel with {item}
Tracking information for your order | {item}, shipment {long}
Transit update for your parcel | {item} left {city}
Sorry, your order is running late | {item} now arrives {date}
Replacement on the way | We dispatched a new {item}
Thanks for shopping | Your order {long} comes to ₹{amt}
Your purchase is complete | {item} will ship soon
Return pickup booked | Our courier will collect {item} on {date}`);
add('otp', 'train', `
Your sign-in code | Enter {code} on the login page
Passcode for {svc} | {code}, use it once
Confirm your email to continue | Type the code {code}
Login attempt on your account | Enter {code} to approve, ignore if it was not you
Approve your payment | Code {code} for ₹{amt}, valid for 5 minutes
Your login link | One-time link for {svc}, expires soon
Authentication needed | Code {code}
Activate your account | Use code {code} to activate {svc}`);
add('reminder', 'train', `
Overdue: your bill has not been paid | Please pay ₹{amt} today
Bill overdue | Late fee will be added after {date}
Your rent is due | ₹{amt} pending for this month
Water bill due on {date} | Pay on time to avoid a late fee
{svc} renews tomorrow | ₹{amt} will be debited from your card
{svc} will renew automatically | Billing date {date}, ₹{amt}
Your membership is ending | Renew before {date} to keep your access
Your appointment is tomorrow | {date}, 10 am, reply to reschedule
See you tomorrow at 6 pm | Appointment with Dr {name}
Your meeting starts in 10 minutes | Join with {name}
Coming up: visit on {date} | Bring your documents
Live class starting soon | {name} is about to begin
Days left to submit your form | Last date {date}
Calendar: school meeting tomorrow | 9 am
Card bill: 3 days left to pay | Total due ₹{amt}`);
add('keep', 'train', `
Flight booked to {city} | Booking reference {long}, web check-in opens later
E-ticket attached | PNR {long}, boarding from {city}
Hotel stay in {city} | Reservation confirmed for {date}
UPI payment successful | You paid ₹{amt} to {name}
Payment of ₹{amt} sent to {name} | Transaction reference {long}
Your card ending {n} was used | ₹{amt} spent at {shop}
Dividend of ₹{amt} credited | Shares held on {date}
Notice from your society office | Lift maintenance on {date}
Notice: power supply off on {date} | From the residents association
Bank statement attached | Password is your date of birth
New login to your account | Windows device in {city}. Was this you?
Recovery email changed | Review your account settings
Congratulations, you are selected | Joining details for the position
Job offer: next steps | Your joining date and documents
Semester results declared | View your marks
Exam timetable released | Check your subjects and dates
Blood test report attached | From the hospital laboratory
Your claim has been approved | ₹{amt} transferred, claim {long}
Rental agreement signed | Final copy attached
Issue {n} assigned to you | {svc} project board
Your complaint is resolved | Ticket {long} closed
Certificate request approved | From the university office
{name} accepted your request | You are now connected
Privacy policy update | Effective {date}
Tax refund issued | Assessment year update`);

add('promo', 'train', `
Personal loan offer just for you | Instant approval, low interest
You are eligible for a loan of ₹{amt},000 | Offer waiting, apply now
Your credit limit offer is waiting | Instant approval in the app`);
add('keep', 'train', `
Unusual sign-in activity detected | Review your recent activity
Your account activity needs review | Unusual login from {city}
Alert: account activity | We noticed something unusual`);

add('promo', 'train', `
Savings on {item} this {fest} | Offers in every store
New collection is here | Fresh looks for the season
Stock up on {item} and save | Bundle prices`);
add('food', 'train', `
Your {food} delivery is complete | Hope you liked the food`);
add('shopping', 'train', `
Order update: new arrival date for {item} | Now arriving {date}
{item} has been delivered | Signed for at the door`);
add('keep', 'train', `
Did you sign in from {city}? | New device login
Was this you? New sign-in from {city} | Review your account`);

const FILL = {
  train: { shop: ['Myntra', 'Amazon', 'Flipkart', 'Croma', 'Ajio', 'Nykaa', 'Decathlon'], food: ['Zomato', 'Swiggy', 'Dominos', 'Blinkit', 'Zepto'], svc: ['GitHub', 'Netflix', 'Spotify', 'Notion', 'LinkedIn', 'Adobe'], rest: ['Biryani Blues', 'Pizza Hut', 'Haldirams', 'Burger King', 'Wow Momo'], item: ['USB cable', 'running shoes', 'headphones', 'cotton shirt', 'water bottle', 'phone case'], city: ['Goa', 'Mumbai', 'Jaipur', 'Pune'], name: ['Rahul', 'Priya', 'Amit', 'Sneha'], fest: ['Diwali', 'Holi', 'summer', 'New Year'] },
  dev: { shop: ['Meesho', 'Lenskart', 'Pepperfry'], food: ['EatSure', 'BigBasket', 'KFC'], svc: ['Slack', 'Canva', 'Hotstar'], rest: ['Behrouz', 'Chai Point'], item: ['desk lamp', 'backpack', 'yoga mat'], city: ['Kochi', 'Shimla'], name: ['Karan', 'Meera'], fest: ['Eid', 'monsoon'] },
  test: { shop: ['Tata Cliq', 'Boat', 'Snapdeal', 'IKEA'], food: ['Faasos', 'McDelivery', 'Swiggy', 'Zomato'], svc: ['Figma', 'Dropbox', 'Zoom', 'Prime'], rest: ['Karims', 'Saravana Bhavan', 'Theobroma'], item: ['coffee mug', 'winter jacket', 'office chair', 'power bank'], city: ['Udaipur', 'Chennai', 'Leh'], name: ['Farhan', 'Ananya', 'Dev'], fest: ['Christmas', 'Onam', 'festive'] },
};
const SENDERS = { promo: ['offers', 'news', 'hello', 'marketing', 'noreply', 'deals'], food: ['noreply', 'order', 'no-reply', 'orders'], shopping: ['auto-confirm', 'orders', 'noreply', 'shipment-tracking', 'no-reply'], otp: ['noreply', 'otp', 'alerts', 'account', 'no-reply'], reminder: ['noreply', 'billing', 'reminders', 'notifications', 'info'], keep: ['noreply', 'alerts', 'info', 'notifications', 'support', 'no-reply', 'account'] };
export const CLASSES = Object.keys(SENDERS);

export function emails(split, perTemplate, seed = 1) {
  let r = seed * 48271 % 2147483647;
  const rnd = () => (r = r * 48271 % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)], F = FILL[split];
  const digits = n => String(Math.floor(10 ** (n - 1) + rnd() * 9 * 10 ** (n - 1)));
  const slot = { ...Object.fromEntries(Object.keys(F).map(k => [k, () => pick(F[k])])), pct: () => pick([10, 15, 20, 30, 40, 50, 60, 70, 80]), amt: () => pick([99, 149, 199, 249, 499, 750, 999]), n: () => 2 + Math.floor(rnd() * 60), long: () => digits(pick([9, 10, 12])), code: () => digits(pick([4, 6, 6, 8])), date: () => `${1 + Math.floor(rnd() * 28)} ${pick(['Jan', 'Mar', 'June', 'Aug', 'Oct', 'December'])}`, word: () => pick(['SAVE', 'YUM', 'NEW', 'GET']) };
  const out = [];
  for (const category of CLASSES) T[category][split].forEach((t, ti) => {
    for (let i = 0; i < perTemplate; i++) {
      const memo = {}, fill = s => s.replace(/\{(\w+)\}/g, (_, k) => memo[k] ??= slot[k]());
      const subject = fill(t.s), snippet = rnd() < (split === 'train' ? .3 : .15) ? '' : fill(t.b);
      const brand = category === 'food' ? memo.food || pick(F.food) : category === 'promo' && rnd() < .25 ? pick(F.food) : memo.svc || pick([...F.shop, ...F.svc]);
      const tab = category === 'promo' ? (rnd() < .85 ? 'CATEGORY_PROMOTIONS' : 'CATEGORY_UPDATES') : rnd() < .1 ? 'CATEGORY_PROMOTIONS' : 'CATEGORY_UPDATES';
      out.push({ category, template: `${category}/${ti}`, subject, snippet, from: `${brand} <${pick(SENDERS[category])}@${brand.toLowerCase().replace(/\W/g, '')}.com>`, labels: ['INBOX', tab], bulk: category === 'promo' || rnd() < .4 });
    }
  });
  return out;
}
