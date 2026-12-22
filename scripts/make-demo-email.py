# Builds a realistic demo email (made-up people, example.com) for README screenshots.
# Run with: python3 scripts/make-demo-email.py test/fixtures/team-update.eml
import io, sys
from email.message import EmailMessage
from email.utils import formataddr, format_datetime
from datetime import datetime, timezone, timedelta
from PIL import Image, ImageDraw, ImageFont

out = sys.argv[1]
bold = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 34)
small = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 18)

def banner():
    im = Image.new('RGB', (1200, 280))
    d = ImageDraw.Draw(im)
    for x in range(1200):
        t = x / 1199
        d.line([(x, 0), (x, 280)], fill=(int(233 - 40 * t), int(81 + 30 * t), int(9 + 60 * t)))
    d.text((70, 90), 'Product update · January 2027', font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 56), fill='white')
    d.text((72, 175), 'Release plan, dates and who does what', font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 34), fill=(255, 236, 224))
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return b.getvalue()

def photo():
    im = Image.new('RGB', (1600, 1000))
    d = ImageDraw.Draw(im)
    for y in range(1000):
        d.line([(0, y), (1600, y)], fill=(40 + y // 20, 90 + y // 12, 140 + y // 10))
    for i, c in enumerate([(233, 81, 9), (37, 99, 235), (22, 163, 74), (147, 51, 234)]):
        d.ellipse([200 + i * 320, 380, 440 + i * 320, 620], fill=c)
    b = io.BytesIO(); im.save(b, 'JPEG', quality=88); return b.getvalue()

def pdf():
    im = Image.new('RGB', (1240, 1754), 'white')
    d = ImageDraw.Draw(im)
    d.text((100, 120), 'Q4 summary', font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 64), fill='black')
    for i, line in enumerate(['Revenue grew 18% on Q3.', 'Two new customers signed.', 'Support replies within 4 hours.']):
        d.text((100, 260 + i * 60), '• ' + line, font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 36), fill=(40, 40, 40))
    b = io.BytesIO(); im.save(b, 'PDF', resolution=150); return b.getvalue()

ics = """BEGIN:VCALENDAR\r
VERSION:2.0\r
PRODID:-//Example//Demo//EN\r
BEGIN:VEVENT\r
UID:kickoff-2027@example.com\r
DTSTAMP:20261222T050000Z\r
DTSTART:20270105T043000Z\r
DTEND:20270105T053000Z\r
SUMMARY:January release kick-off\r
LOCATION:Meeting room 2\r
END:VEVENT\r
END:VCALENDAR\r
"""

msg = EmailMessage()
msg['From'] = formataddr(('Dilini Wickramasinghe', 'dilini@example.com'))
msg['To'] = ', '.join([formataddr(('Kasun Fernando', 'kasun@example.com')), formataddr(('Amara Silva', 'amara@example.com')), formataddr(('Ruwan Jayasuriya', 'ruwan@example.com'))])
msg['Cc'] = formataddr(('Product team', 'product@example.com'))
msg['Subject'] = 'January release plan and kick-off 🚀'
msg['Date'] = format_datetime(datetime(2027, 1, 4, 9, 15, tzinfo=timezone(timedelta(hours=5, minutes=30))))
msg['Message-ID'] = '<jan-plan-2027@example.com>'
msg.set_content("""Hi team,

Here is the plan for the January release. The kick-off is on Tuesday 5 January at 10:00 in meeting room 2; the invite is attached.

Milestones
- Feature freeze: Friday 15 January (Kasun)
- Testing week: 18-22 January (Amara)
- Release: Tuesday 26 January (Ruwan)

The full plan is at https://example.com/plan.

Thanks,
Dilini
""")
html = """<html><head><style>
  .wrap { max-width: 620px; margin: 0 auto; }
  table.plan { border-collapse: collapse; width: 100%; margin: 12px 0 20px; }
  table.plan th { text-align: left; background: #fff4ec; color: #9a3a06; padding: 8px 10px; border-bottom: 2px solid #e95109; }
  table.plan td { padding: 8px 10px; border-bottom: 1px solid #eee; }
  .button { display: inline-block; background: #e95109; color: #fff !important; text-decoration: none; padding: 10px 18px; border-radius: 4px; font-weight: bold; }
  .muted { color: #777; font-size: 12px; }
</style></head><body><div class="wrap">
<img src="cid:banner@example.com" alt="Product update, January 2027" width="600" style="display:block;width:100%;border-radius:6px">
<p>Hi team,</p>
<p>Here is the plan for the <b>January release</b>. The kick-off is on <b>Tuesday 5 January at 10:00</b> in meeting room 2; the invite is attached.</p>
<table class="plan">
<tr><th>Milestone</th><th>Date</th><th>Owner</th></tr>
<tr><td>Feature freeze</td><td>Friday 15 January</td><td>Kasun</td></tr>
<tr><td>Testing week</td><td>18–22 January</td><td>Amara</td></tr>
<tr><td>Release</td><td>Tuesday 26 January</td><td>Ruwan</td></tr>
</table>
<p><a class="button" href="https://example.com/plan">Open the full plan</a></p>
<p>Thanks,<br>Dilini</p>
<p class="muted">Sent with a newsletter tool <img src="https://example.com/open.gif?id=8841" width="1" height="1" alt=""></p>
</div></body></html>"""
msg.add_alternative(html, subtype='html')
msg.get_payload()[1].add_related(banner(), 'image', 'png', cid='<banner@example.com>', filename='banner.png')
msg.add_attachment(pdf(), maintype='application', subtype='pdf', filename='Q4 summary.pdf')
msg.add_attachment(photo(), maintype='image', subtype='jpeg', filename='team-photo.jpg')
msg.add_attachment(ics.encode(), maintype='text', subtype='calendar', filename='kick-off.ics')
open(out, 'wb').write(bytes(msg))
print('ok', len(bytes(msg)))
