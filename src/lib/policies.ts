// The default text of each policy page. Admins can replace any of them (Admin → Rules & policies); the
// edited version is stored on the server and shown instead (components/legal-page.tsx).
import type { LegalSection } from '@/components/legal-page';

export type Policy = { title: string; updated: string; intro: string; sections: LegalSection[] };
export type PolicyKey = 'monetization' | 'ads' | 'verification' | 'terms' | 'privacy' | 'cookies' | 'takedown' | 'dataprotection';

export const DEFAULT_POLICIES: Record<PolicyKey, Policy> = {
  monetization: {
        title: "Monetization Policy",
        updated: "3 November 2026",
        intro: "There are three ways to earn on Saligue. Share & earn and tips are open to everyone from the first day. The ad income program is for established shops. Each comes with clear rules.",
        sections: [
          {
            heading: 'Ad income program: who can join',
            paragraphs: [
              'An account with a profile photo and full shop address, active for at least 4 months (120 days).',
              'At least 10,000 clients (people who follow your shop).',
              'At least 5,000,000 views of your outfits in the last 90 days.',
              'No outfits removed for breaking Saligue’s rules in the last 90 days.',
              'When you meet every requirement, apply in Seller Center → Earnings. INDECIANA reviews each application and may refuse shops that seem to have bought clients or views.',
            ],
          },
          {
            heading: 'Share & earn (open to everyone)',
            paragraphs: [
              'Anyone with an account earns when people buy from the links they share, with no minimum number of followers or views. Tap Share on any outfit or look while you are logged in: the link carries your name.',
              'If someone opens your link and buys that outfit within 7 days, you earn 3% of the outfit’s price, up to $5 per outfit. If they open several people’s links to the same outfit, the last link they opened counts.',
              'Saligue pays this reward from its own income. The shop pays nothing extra and the buyer pays the same price.',
              'You earn only when the order is delivered with no open problem. Cancelled or refunded orders earn nothing. Your own purchases, and outfits from your own shop, never earn a reward.',
              'Orders paid online count as soon as they are delivered. Orders paid in cash, by Mobile Money to the shop or at pickup are checked by Saligue first, because Saligue did not receive that money. Saligue may refuse a reward for a sale that does not look real.',
              'You are responsible for any taxes on your rewards.',
              'Me → Share & earn shows every sale from your links and what is on its way, ready or paid. Add your Mobile Money number there; Saligue sends what is ready to it.',
              'Sharing links in spam, or buying through your own links with another account, leads to the loss of unpaid rewards and removal from Saligue.',
            ],
          },
          {
            heading: 'Tips (open to everyone)',
            paragraphs: [
              'Anyone with an account can receive tips: shops and Community teachers, with no minimum number of clients or views.',
              'Gifts in lives: viewers buy coins in packs (100 coins = $1, online or by Mobile Money) and send gifts while a shop is live. Each gift counts as a tip to the shop, with the same share and the same payouts. Coins can’t be turned back into money and don’t expire.',
              'Supporters choose $1, $2, $5, $10 or $20. You receive 90%; Saligue keeps 10% to run the service.',
              'Add your Mobile Money number in Me → My tips. Saligue sends what you are owed to it, and you see every tip and payout there.',
              'Asking for tips in exchange for fake reviews, follows or views is not allowed and leads to removal from Saligue.',
            ],
          },
          {
            heading: 'Ad income program: how much you earn',
            paragraphs: [
              'Each month, 50% of Saligue’s advertising income is shared among all monetized shops.',
              'Your share depends on points you earn that month: 1 point per outfit view, 50 points per outfit sold and delivered, and 5 points per new client. Your earnings = the creators’ pool × your points ÷ all creators’ points.',
              'Example: in March Saligue earns $10,000 from ads, so the creators’ pool is $5,000. Shop A has 400,000 views, 300 outfits sold and 2,000 new clients: 400,000 + 15,000 + 10,000 = 425,000 points. All monetized shops together have 1,700,000 points. Shop A receives $5,000 × 425,000 ÷ 1,700,000 = $1,250.',
              'Why two shops receive different amounts: each is paid for its own share of the month’s points. A shop that sells more, is viewed more or gains more clients earns more points, so a bigger part of the same pool. The pool itself changes each month with Saligue’s ad income.',
              'Only real activity counts: one view per shopper per outfit per day, and only orders that were delivered (not cancelled or returned).',
              'Seller Center → Earnings shows your points, everyone’s points and your estimate during the month. The final amount is calculated after the month ends.',
            ],
          },
          {
            heading: 'Payouts',
            paragraphs: [
              'Payouts are sent by Mobile Money to the number you give, in the first days of the following month. Make sure the number and name are correct; Saligue is not responsible for money sent to a number you entered wrongly.',
              'Who sends the money: Saligue does not pay earnings out of its own pocket. Earnings are sent through the licensed payment partner named on the Data Protection page (Me → Policies → Data Protection), which decides how the Mobile Money reaches you. If no partner is recorded yet, or payouts are paused, nothing is sent — and nothing is lost: what you earned stays on your account and is paid once payouts run again.',
              'What is a sale and what is a reward: settling a shop for its own delivered sales is the shop\'s own money and is paid once the order is delivered. A reward — Share & earn, a tip, a gift in a live — is money Saligue pays for something other than the outfit itself.',
              'Two things can hold a payout back without cancelling it: a monthly payout limit, and, if Saligue turns it on, a requirement that your identity is verified first. Both are shown on the Data Protection page, and the reason is shown to you rather than kept quiet.',
              'You are responsible for any taxes on your earnings.',
            ],
          },
          {
            heading: 'Not allowed',
            paragraphs: [
              'Buying or faking clients, views, likes or orders, using several accounts, or asking others to click your outfits in exchange for money or favours.',
              'Selling counterfeit or misleading outfits, or breaking the Terms of Service or the Ads Policy.',
              'Breaking these rules can lead to the loss of unpaid earnings, suspension from monetization, or closing of the account.',
            ],
          },
          {
            heading: 'Changes',
            paragraphs: ['Saligue may change the requirements, the share or the points, and will announce changes in the app at least 30 days before they apply to your earnings.'],
          },
        ]},
  verification: {
    title: 'Verification Policy',
    updated: '23 October 2026',
    intro: 'The blue check (✓) next to a name means Saligue checked who is behind the account: a person with an ID card or passport, or a business with its registration. Verification is optional — you can sell, go live, teach and earn without it. It exists for trust.',
    sections: [
      { heading: 'Who can ask', paragraphs: ['Anyone with a Saligue account: shoppers, shops and Community teachers.', 'A person sends an ID card (front and back) or a passport photo page, and a photo of themselves holding it. A business sends its registration certificate (e.g. RDB), the owner’s ID or passport and a photo of the owner holding it.'] },
      { heading: 'Price', paragraphs: ['The badge costs $2.53 per month, paid online or by Mobile Money with a reference. Your documents are checked once; each payment keeps the badge for 30 days.', 'Saligue reminds you 3 days before the month ends. If you don’t renew, the badge disappears at the end of the month; renew any time to get it back without sending documents again.', 'If Saligue cannot approve your first request, you can send new photos within 30 days without paying again. Months already paid are not refunded.'] },
      { heading: 'How we protect your documents', paragraphs: ['Your document photos are stored privately on Saligue’s own server, never on public links, and only Saligue admins with the right to check accounts can open them.', 'They are deleted as soon as the check is finished, approved or not. Saligue keeps only the result, the type of document, the country and the last 4 characters of the number.'] },
      { heading: 'What the badge means — and what it does not', paragraphs: ['It means the name and documents matched when they were checked. It does not mean Saligue recommends the shop or guarantees its outfits; reviews, the Terms of Service and the Ads Policy still apply.'] },
      { heading: 'Losing the badge', paragraphs: ['Saligue removes the badge if the documents turn out to be false, if the account is sold or given to someone else, or after serious breaks of the Terms of Service. Using false documents leads to closing of the account.'] },
    ],
  },
  takedown: {
    title: 'Notice and Takedown Policy',
    updated: '4 November 2026',
    intro: 'If an outfit on Saligue uses a photo, a brand or a design that is yours, tell us and we will act. You do not need a Saligue account to send a notice.',
    sections: [
      { heading: 'How to send a notice', paragraphs: [
        'Use the form at /takedown. Give your name and an email address we can answer to, the link to the outfit (or its number), and say what is yours and why: a photo you took, a design you made, your brand or logo, or a photo of you.',
        'One outfit per notice. If several outfits use your work, send one notice for each, so that each decision is about one listing.',
        'You can send a notice as a person or for a business. If you send it for someone else, say who you act for.',
      ] },
      { heading: 'What happens next', paragraphs: [
        'If your notice names one of our outfits and you confirm that it is accurate and made in good faith, that outfit is hidden from shoppers at once, while INDECIANA checks it. You get an email with a reference at that moment, and the shop is told the outfit is hidden and why.',
        'INDECIANA reads it within a few working days. We may ask you for proof that the work is yours, and we pass the shop’s answer to you. Then one of three things happens: the outfit stays hidden, it is removed, or it comes back — and we write to you either way.',
        'Without those two confirmations the notice is still kept and read, but nothing is hidden until INDECIANA has looked at it. Notices from one connection are limited each day, so a notice cannot be used to push a shop off Saligue.',
        'If the outfit is the shop’s own work — a design they made, a photo they took — it stays. Using notices to remove honest listings breaks the Terms of Service, and a notice that is knowingly false can make its sender responsible for the loss it causes.',
      ] },
      { heading: 'If your outfit was hidden by a notice', paragraphs: [
        'You are told in the app. Answer in Help & Support with anything that shows the outfit is yours to sell: the original photo, a receipt, a design file, a registration. INDECIANA reads both answers before deciding.',
        'An outfit hidden by mistake is put back on Saligue, and the notice stays on file with the decision.',
      ] },
      { heading: 'Photos of people', paragraphs: [
        'A photo of you that someone else listed as their outfit is treated the same way: send a notice with “my photo or my face” and it is hidden while we check. Do not send a photo of someone else without their agreement.',
      ] },
      { heading: 'Counterfeit outfits', paragraphs: [
        'Selling counterfeit outfits is not allowed whatever this policy says (see the Terms of Service). Brand owners can also use the report button on an outfit, which hides it after several reports from different shoppers.',
      ] },
    ],
  },
  ads: {
        title: "Ads Policy",
        updated: "17 November 2026",
        intro: "Saligue Ads let shops show their fashion outfits to more shoppers. Every ad is reviewed before it runs, so shoppers can trust what they see. These rules apply to every ad.",
        sections: [
          {
            heading: 'How ads work',
            paragraphs: [
              'You choose one of your outfits on sale, a budget (from the minimum shown in Seller Center) and a number of days. Your ad appears as “Sponsored” in For You and Explore.',
              'You pay once, up front. Each view of your ad uses a small part of the budget (the price per 1,000 views shown when you create the ad). The ad stops when the budget is used or the days are over. You can pause it at any time.',
              'A view is counted only when your ad stays on the shopper’s screen for at least one second (half of it in Explore, most of the screen in For You). Each ad shown carries a one-time code checked by Saligue’s server, so views can’t be repeated or made up. At most three views a day per shopper and six per network (phone or Wi-Fi) are counted, so many accounts on one device can’t use up your budget. Views by your own account are never counted.',
              'Money your ad does not use when its days are over goes back to your ad balance automatically, and pays for your next ad. Seller Center → Ads shows your balance and every line of it.',
              'Seller Center → Ads shows, day by day, the views, clicks, orders and sales from each ad, and what it cost: spent = views × the price per view. An order counts as coming from your ad when the buyer clicked it in the last 7 days, or saw it in the last day; cancelled orders are left out.',
            ],
          },
          {
            heading: 'Learning ads',
            paragraphs: [
              'A Learning ad is shown full screen in Learn, between two lessons: never before the third lesson, never more than one in every five, and never over a lesson that is playing. It is an ad of its own, chosen instead of For You and Explore.',
              'Because it reaches people who are learning about fashion, a view of a Learning ad costs five times the usual price per 1,000 views. Both prices are shown before you pay.',
              '60% of what Learning ads earn each month is shared among teachers by the popularity of their lessons that month — 1 point per view, 3 per lesson watched to the end, 5 per like and 10 per thank-you, from other people — and Saligue keeps 40%. It goes into each teacher’s Saligue balance when the month closes. A teacher’s own views and likes never count, and a shop’s ad is never shown after its own lessons.',
              'Everything a person earns on Saligue (tips, Share & earn, monetization and Learning ads) is kept in their Saligue balance in US dollars. They withdraw the amount they want, from $50 up to their balance, whenever they like, and every withdrawal is paid by Mobile Money on the 15th of the month, without needing anyone’s approval. A withdrawal can be cancelled until then. One that cannot be paid on the 15th (the account is suspended, or payouts are paused) waits for the next 15th; one that fails (a wrong number) comes back to the balance.',
            ],
          },
          {
            heading: 'What may be advertised',
            paragraphs: [
              'Only fashion outfits that you have in stock and that follow the Terms of Service: clothes, shoes, bags, accessories and jewellery, beauty and hair (wigs, hair extensions, make-up, perfume, skincare), and underwear and sleepwear.',
              'The photo, name, price and description must be honest and must match what the buyer receives.',
            ],
          },
          {
            heading: 'Not allowed',
            paragraphs: [
              'Counterfeit or fake branded outfits, and outfits you have no right to sell.',
              'Misleading prices or claims, “bait” prices, and photos of a different outfit.',
              'Nudity or sexual content, hate, violence, discrimination, or content aimed at children in an inappropriate way.',
              'Anything that is not fashion, and anything illegal in Rwanda.',
            ],
          },
          {
            heading: 'Review, refusal and refunds',
            paragraphs: [
              'INDECIANA reviews each ad after payment, usually within one working day. If an ad is refused before it runs, the full budget goes back to your ad balance at once. If an ad is stopped while running because it breaks this policy, the unused budget goes back to your ad balance. To have your balance paid back by Mobile Money instead, ask through Help & Support.',
              'Shops that repeatedly break this policy may lose the right to advertise and to be monetized.',
            ],
          },
        ]},
  terms: {
        title: "Terms of Service",
        updated: "11 November 2026",
        intro: "These terms apply when you use Saligue, the fashion marketplace by INDECIANA, on the web or in the app. By creating an account or using Saligue you accept them. If you do not agree, please do not use Saligue.",
        sections: [
          {
            heading: 'Who we are and what Saligue does',
            paragraphs: [
              'Saligue connects buyers with independent shops and with INDECIANA, our own fashion house. Shops list their outfits; buyers can see themselves wearing them in the Fitting Room, order them and contact the shop.',
              'Except for outfits sold by INDECIANA, the shop that lists an outfit is the seller. Saligue is not a party to the sale between a buyer and an independent shop.',
            ],
          },
          {
            heading: 'Your account',
            paragraphs: [
              'You must be at least 16 years old to create an account. Give true information and keep your password secret; you are responsible for what happens with your account.',
              'You can browse, like and add to your bag as a guest. Selling outfits requires a registered account.',
              'We may suspend or close accounts that break these terms, defraud others or harm Saligue or its users.',
              'A suspension signs the account out everywhere and stops it signing in. If it is not restored, the account and everything in it is permanently deleted 90 days after the suspension; the reason and the deletion date are shown to the person when they try to sign in, and restoring the account before that date clears the deadline.',
            ],
          },
          {
            heading: 'Buying',
            paragraphs: [
              'Prices are set by each shop and shown in US dollars unless stated otherwise. When you check out, one order is created for each shop in your bag.',
              'You can pay online (card or Mobile Money through Flutterwave, when available), or directly to the shop: by Mobile Money to the shop’s number, in cash on delivery, or at the shop when you pick the outfit up.',
              'Buyer protection for online payments: Saligue keeps the money until the order reaches you. Every order has a 4-digit handover code in My orders: give it to the shop only when you have the order in your hands (that confirms delivery). Without the code, you tap “I received it”, or the order counts as received 7 days after the shop marks it shipped (3 days for trusted shops with at least 5 clean deliveries). You can tap “Problem with my order” until then and up to 14 days after delivery (2 days when you gave the code): the shop is not paid for that order while Saligue looks at it with you both, and if the outfit never arrived or is not what was described, Saligue refunds you.',
              'When you pay the shop directly, the money goes to the shop, not to Saligue. Delivery times, returns and refunds are agreed with the shop. If something goes wrong, contact the shop first, then report the problem in My orders or through Help & Support and we will help resolve it.',
            ],
          },
          {
            heading: 'Selling',
            paragraphs: [
              'Shops must give a real name, phone number and full address, describe outfits honestly (size, colour, condition), use their own photos and keep their listings up to date.',
              'Shops must confirm or cancel orders promptly, deliver what was ordered and mark payments as received only when they have the money.',
              'What may be sold: clothes, shoes, bags, accessories and jewellery (earrings, bracelets, necklaces, rings, watches), beauty and hair (wigs, hair extensions, braids, lipstick, make-up, nail polish, perfume, skincare), and underwear and sleepwear.',
              'Underwear and sleepwear are shown on a mannequin or laid flat, never worn by a person.',
              'Make-up, perfume and skincare are sold sealed and unused, with the expiry date in the photos or the description.',
              'Not allowed: counterfeit or stolen goods, outfits that are illegal to sell, misleading photos or prices, and asking buyers to pay outside the payment methods shown at checkout.',
            ],
          },
          {
            heading: 'Fees for shops',
            paragraphs: [
              'Listing outfits, going live and selling are free to start. Saligue takes a fee of 0.57% of each delivered order, fixed on the order when it is placed. A new shop pays no fee during its first 90 days. There is no monthly charge.',
              'Orders paid online: Saligue receives the payment and sends the shop the order total minus the fee by Mobile Money, once the order is delivered (the same day when the customer’s handover code is entered). Shops can tap “Request payout now” in Sales. Orders paid to the shop directly (Mobile Money to the shop, cash on delivery, pickup): the shop sends Saligue the fee. Seller Center → Sales shows every amount.',
              'Saligue tells shops at least 30 days before it raises the fee; a change never affects orders already placed.',
            ],
          },
          {
            heading: 'The Fitting Room and AI features',
            paragraphs: [
              'The Fitting Room shows how outfits could look on you. It is a preview made by artificial intelligence, not a guarantee of fit, size or colour. Always check the size details of an outfit.',
              'Use only photos of yourself in the Fitting Room. Uploading a photo of someone else, of a child, or using the pictures it makes to embarrass or deceive anyone is not allowed and can lead to your account being closed.',
              'Suggestions such as "Complete the look" are made automatically from the outfits in stock and may include outfits from INDECIANA.',
            ],
          },
          {
            heading: 'Your content',
            paragraphs: [
              'You keep the rights to the photos, comments and sounds you post. You allow Saligue to show them in the app and website so that Saligue can work.',
              'Shoppers can Resaligue (repost) outfits to their followers, and download an outfit’s photo or video for their own use; downloads carry the Saligue logo and the shop’s name. Re-uploading someone else’s photos as your own outfits is not allowed.',
              'Do not post content that is unlawful, hateful, harassing, sexual, or that belongs to someone else. We may remove such content. If an outfit uses a photo, brand or design of yours, send a notice at /takedown: the outfit is hidden at once while INDECIANA checks it, and the shop is told why and may answer.',
            ],
          },
          {
            heading: 'Responsibility',
            paragraphs: [
              'We work to keep Saligue available and safe but cannot promise it will always be free of errors or interruptions.',
              'As far as the law allows, Saligue is not responsible for the products, delivery or behaviour of independent shops, or for indirect losses. Nothing in these terms limits rights you have under consumer protection law.',
            ],
          },
          {
            heading: 'Changes and contact',
            paragraphs: [
              'We may update these terms. If the changes are important we will tell you in the app or by email before they apply. Using Saligue after that means you accept the new terms.',
              'These terms are governed by the laws of the Republic of Rwanda.',
            ],
          },
        ]},
  privacy: {
        title: "Privacy Policy",
        updated: "11 November 2026",
        intro: "This policy explains what information Saligue by INDECIANA collects, why, and the choices you have. We collect only what Saligue needs to work, and we never sell your personal information.",
        sections: [
          {
            heading: 'What we collect',
            paragraphs: [
              'Account: your name, email address, password (stored only as a secure hash) and whether you buy or sell. If you continue with Google, we receive your name and email address from Google.',
              'Shops: shop name, phone and WhatsApp number, address and opening hours, which are shown publicly with your outfits.',
              'Shopping: your bag, saved outfits, likes, Resaligues, comments, orders and the delivery address and phone number you enter at checkout.',
              'History: the outfits you open, and the ones that fill the screen while you scroll the feed, kept in My Saligue → History so you can find them again. Only you see this list. It is kept whether or not you allow personalisation (see the Cookie Policy), and you can remove one outfit or clear the whole list at any time there, or in Settings → For You.',
              'Messages: what you write to shops or customers in Saligue Messages, so both sides can read the conversation. The other person also gets an email that a message is waiting.',
              'Reviews: the stars and text you post about outfits you received, shown publicly with your first name.',
              'Payments: when you pay online, Flutterwave handles your card or Mobile Money details on its own secure page. Saligue receives only whether the payment succeeded, the amount and a reference — never your card number or PIN.',
              'Profile photo: sellers add a profile photo, shown publicly with their shop.',
              'Lives: a live is recorded on the host’s phone so people can watch it again (a replay on the shop’s profile). It shows what viewers saw: the host and any guest who joined on camera, with their sound. Guests are told before they join. The host can delete a replay at any time.',
              'Support: the messages you send us.',
              'Security: to protect accounts and payments, Saligue records signs of attack (wrong passwords, refused admin requests, scans, attack text, fake payment calls) with the internet address and country they came from. Addresses that clearly attack Saligue are blocked for a while. These records are seen only by Saligue’s security admins and deleted after 90 days.',
              'The days you use Saligue (the date only, not what you did or for how long): counted in Saligue’s own totals, such as how many people come back after a week. Never shown to anyone, and deleted with your account.',
              'Links you share: when you share an outfit or a look while logged in, the link carries your account number, so you can earn from purchases it brings (Share & earn). Whoever opens it is linked to you for that outfit for 7 days. Only the totals of your sales are shown to you, never who bought.',
              'Your country: worked out on Saligue’s own server from your internet address (IP Geolocation by DB-IP, db-ip.com), never sent to anyone else. It decides which features are available where you are, and helps show you lives and shops close to you first. Your city comes only from addresses you gave us (a delivery address or your shop). It is not shown to anyone.',
            ],
          },
          {
            heading: 'Your photo in the Fitting Room',
            paragraphs: [
              'The photo you add in the Fitting Room is processed by AI on your own device and kept only on that device. It is not uploaded to Saligue.',
              'To show you really wearing clothes (tops, jackets, trousers, dresses), the Fitting Room sends your photo and the garment picture to the realistic try-on AI when you put clothes on. Depending on which is working, that is Saligue’s own AI server, FASHN through fal.ai, or the open Leffa, IDM-VTON and Kolors models hosted on Hugging Face. Each receives the two pictures only to create that image. Shoes, hats, glasses and bags are placed on your device without sending anything. Remove your photo at any time with the bin button.',
              'Saligue does not keep your photo. The finished picture is kept on Saligue’s server for at most 24 hours, so trying the same outfit again is instant, and then deleted.',
              'Before your first photo, the Fitting Room asks you to confirm it is a photo of you. Using photos of other people, or of children, is not allowed.',
            ],
          },
          {
            heading: 'How we use it',
            paragraphs: [
              'To run your account, show your outfits, pass your order and delivery details to the shop you buy from, and let shops update you on your order.',
              'To send you notifications and emails about your account, orders, payments and password resets.',
              'To recommend outfits you may like, based on what you like, save and wear in the Fitting Room.',
              'To keep Saligue safe and to solve problems you report.',
            ],
          },
          {
            heading: 'Who sees it',
            paragraphs: [
              'Shops see the name, phone number, delivery address and outfits of orders placed with them. Comments and likes counts are public. A Resaligue (repost) is public too: it shows on your profile and in the Following feed of the people who follow you, with your name; the shop is told. You can take it back at any time.',
              'We use service providers to send email and, if you choose it, Google to sign you in. They may use your information only to provide that service.',
              'We share information with authorities only when the law requires it.',
            ],
          },
          {
            heading: 'On your device',
            paragraphs: [
              'Saligue stores a sign-in key, your Fitting Room photo, your outfit and your last delivery address in your browser or app storage. Clearing the app data removes them.',
            ],
          },
          {
            heading: 'How long we keep it',
            paragraphs: [
              'We keep your account information while your account exists, and order records for as long as needed for the shops and the law. Password reset links expire after one hour.',
            ],
          },
          {
            heading: 'Your rights',
            paragraphs: [
              'You can see and change your details in your account settings. You can delete your account yourself in Settings → Delete my account: your profile, comments, likes, Resaligues, follows, looks, history and (for shops) outfits, lessons and replays are removed, and the account can’t sign in again. Orders already placed are kept for the shop’s accounts, without the buyer’s name, email, phone or address (a shop’s name stays on its customers’ receipts). You can download everything we keep about you at any time in Settings → Download my data (one file you can keep or take elsewhere). You can also ask us to correct your information through Help & Support.',
            ],
          },
          {
            heading: 'Changes',
            paragraphs: ['If we change this policy in an important way, we will tell you in the app or by email first.'],
          },
        ]},
  cookies: {
        title: "Cookie Policy",
        updated: "11 November 2026",
        intro: "Saligue uses a small number of cookies and on-device storage to keep you signed in, remember your choices and, if you allow it, personalise your For You feed. We do not use advertising cookies, and we never sell or share this data with advertisers.",
        sections: [
          {
            heading: 'Essential cookie',
            paragraphs: [
              'saligue_session: keeps you signed in (also as a guest, so your bag, saves and orders stay with you). It is HttpOnly, so scripts on the page cannot read it, sent only over a secure connection on the live site, and expires after 60 days or when you log out.',
              'This cookie is needed for Saligue to work, so it does not need your consent. Blocking it in your browser signs you out each time you close the app.',
            ],
          },
          {
            heading: 'Personalisation (For You)',
            paragraphs: [
              'saligue_consent: remembers your choice in the cookie banner ("all" or "essential"), for one year.',
              'With "OK, personalise", Saligue records which outfits you open, how long you watch them in the feed, what you try on, add to your bag, message shops about or skip quickly, linked to your account. Together with likes, saves, Resaligues and orders, and with what shoppers with similar taste enjoy, this decides the order of your For You feed. It is kept for up to 6 months.',
              'With "Essential only" nothing of this is recorded. You can switch it off or clear what was learned any time in Settings → For You.',
              'History (My Saligue → History) is not part of this choice: it lists the outfits you open or scroll past so you can find them again, is visible only to you, and is kept with "Essential only" too, because it is a list you asked for rather than something used to rank your feed. Remove one outfit or tap Delete all there, or use Clear my history in Settings → For You.',
            ],
          },
          {
            heading: 'Storage on your device',
            paragraphs: [
              'Saligue also keeps a few things in your browser’s local storage: your session key, your last delivery address (to fill checkout faster), your Fitting Room photo and outfit, and your cookie choice. They never leave your device unless you use them (for example, placing an order sends the delivery address to the shop).',
              'The AI models used for search and try-on are saved in your browser’s cache after the first download, so they load faster next time.',
            ],
          },
          {
            heading: 'Other services',
            paragraphs: [
              'When you pay online, you are sent to Flutterwave’s secure payment page, which sets its own cookies under its own policy. When you sign in with Google, Google sets its own cookies.',
              'Fonts are loaded from Google Fonts, which receives your IP address to deliver them.',
            ],
          },
          {
            heading: 'Your choices',
            paragraphs: [
              'You can delete cookies and site data at any time in your browser settings; this signs you out and clears the outfits saved on this device.',
              'You can change your choice in the cookie banner by clearing this site’s data, which shows the banner again.',
            ],
          },
        ]},
  dataprotection: {
        title: "Data Protection",
        updated: "4 November 2026",
        intro: "This page says who is responsible for your information, what Saligue keeps and for how long, what was weighed before building the AI that dresses you in an outfit, and who sends money to people who earn on Saligue. It is written against what the program actually does, so you can check it.",
        sections: [
          {
            heading: 'Who is responsible',
            paragraphs: [
              'INDECIANA Ltd, which runs Saligue, is the controller of your information. Its address, the registration number issued by Rwanda’s data protection authority once it is issued, and the contact for data questions are shown at the top of this page.',
              'For anything about your information, write to that contact, or from Help & Support if no contact is shown yet. You can also complain to the National Cyber Security Authority in Rwanda.',
            ],
          },
          {
            heading: 'What we keep, why, and for how long',
            paragraphs: [
              'Your account: name, email, password (stored only as a hash), photo, language, and the version of these Terms you accepted. Kept until you delete your account. Basis: the agreement between us.',
              'Your orders: name, phone, delivery details, what you bought, the handover code. Kept with the order until your account is deleted, because a delivery can be questioned long after it happens. Basis: the agreement between us.',
              'Money: amounts, the Mobile Money number you give us and the name on it, and the reference of each payout. Kept with your account, because a payment can be disputed later. Basis: the agreement, and keeping records of payments.',
              'Your shop or outfits, if you sell: shop name, shop phone, outfit photos, prices. Public while the outfit is for sale. Removed when you delete the outfit or the account.',
              'What the feed learns: which outfits you open, how long you watch, what you try on, skip or ask a shop about. Old signals fade (half of their weight is lost about every three weeks). Basis: our legitimate interest in showing clothes you may want, and you can switch it off or clear it in Settings → For You at any time.',
              'Security: the address a request came from, what was asked, and blocked addresses. Security events are deleted after 90 days. Basis: keeping Saligue and its users safe.',
              'Moderation: reports, what was decided, and notices from rights-holders. Kept with the account so a decision can be explained. When an outfit is hidden after reports, the person is told an outfit was hidden, never who reported it.',
              'The full list — each purpose, the exact data, the basis, the retention and the tables it lives in — is shown on this page under "Record of processing". It is generated from the same description the server uses (server/compliance.mjs), so it cannot quietly drift from the code.',
            ],
          },
          {
            heading: 'Your own photo and the AI',
            paragraphs: [
              'You choose the photo; Saligue never takes one. Before any try-on, the app asks once per device whether you want to use your own photo, and the server refuses to make a look without that answer.',
              'By default the look is made on your own phone: the body points, the clothing map and the drawn outfit are all worked out on the device. Your photo is not uploaded at all on that path.',
              'The realistic look is different and it is the only time a photo leaves your phone: the picture is sent to an AI engine (Saligue’s own AI server when one is connected, otherwise a paid service, otherwise a free public demo). It is used to produce that one look and nothing else. It is never published, never shown to the shop, never used for advertising and never used to train a model.',
              'A look made by a realistic engine is kept on Saligue’s server for 24 hours so you can move between screens without waiting again, then it is deleted. The body points are never sent to the server, and a look is stored under a hash of its inputs, not under your name.',
              'Every realistic look is checked before you see it: if the outfit was not really drawn, or other clothes or the face changed, the picture is thrown away and tried once more instead of being shown. That is deliberate — a try-on that dresses you in something the shop is not selling would be a lie.',
            ],
          },
          {
            heading: 'Who sees it',
            paragraphs: [
              'Other people see what you publish: your name, photo, shop, outfits, comments, lessons and lives. They never see your email, your phone, your orders or your try-on photos.',
              'A shop sees the orders placed with it, and the delivery details needed to bring them. When you pay online, the payment provider (Flutterwave) handles the card or Mobile Money details; Saligue never sees them.',
              'When a payout is made, the licensed payment partner and the mobile-money operator see the number and the name on it, because they are the ones moving the money.',
              'Saligue’s admins can see accounts, orders and moderation records when they need to, and main admins are told when an admin account is added, changed or uses its powers.',
            ],
          },
          {
            heading: 'Your rights',
            paragraphs: [
              'You can see and correct your details in your account settings.',
              'You can download everything Saligue keeps about you in Settings → Download my data: one file, at any time, with no request to make.',
              'You can delete your account yourself in Settings → Delete my account. Your profile, outfits, comments, likes, Resaligues, follows, looks and history are removed and the account can no longer sign in; orders already placed stay with the shops, without your name, email, phone or address.',
              'You can switch off personalisation, clear what was learned about you, refuse the try-on, and turn off notifications.',
              'You can object to a decision, or ask us to explain one, through Help & Support. You can complain to the data protection authority in Rwanda.',
            ],
          },
          {
            heading: 'Children',
            paragraphs: [
              'Saligue is for people of 16 and over. Signing up asks you to confirm your age and to accept the Terms and this page, and the version you accepted is recorded on your account.',
              'Because a try-on uses a photo of a body, the try-on separately asks for your agreement before it is used, and the Fitting Room’s photo never leaves your device unless you choose a realistic look.',
              'If you believe a child is using Saligue, tell us from Help & Support and the account is suspended while it is checked.',
            ],
          },
          {
            heading: 'Where it is kept',
            paragraphs: [
              'Your account, orders and outfits are kept on Saligue’s own server. Some things are handled by services outside Rwanda: the mail account that sends Saligue’s emails, Google when you choose to sign in with Google, Flutterwave when you pay online, and the AI engine when a realistic look is made and Saligue is not running its own.',
              'Saligue keeps an AI engine of its own (ai-server/) so that a deployment can keep photos inside its own servers; when a free public demo is used instead, that is shown to admins and can be replaced at any time.',
            ],
          },
          {
            heading: 'How we keep it safe',
            paragraphs: [
              'Passwords are stored only as hashes, sessions are HttpOnly cookies, and every admin action is written to a log. Security events are deleted after 90 days and blocked addresses are recorded while they stay blocked.',
              'Documents sent for a verification badge are deleted from the server as soon as the check is decided; only the result, the last four characters of the document number and the country are kept.',
              'Data protection is assessed before a feature that touches bodies or money is built, and the assessment for the AI try-on is published on this page, including the risks that remain.',
            ],
          },
          {
            heading: 'Changes',
            paragraphs: ['If this page changes in an important way, we will tell you in the app or by email before the change applies.'],
          },
        ]},
};
