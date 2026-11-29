# MDPI Layout Reviewer: Word add-in (VSTO)

Add-in สำหรับ Word ที่เปิดตัวตรวจ MDPI Layout Reviewer **ตัวเดียวกับเว็บ** ไว้ในแถบด้านข้างของ Word
ทำงาน **offline ทั้งหมด** ไฟล์ต้นฉบับไม่ออกจากเครื่อง

- โค้ดตัวตรวจไม่ได้เขียนใหม่ ตอน build จะสร้างหน้า `index.html` จาก `../src` (คำสั่งเดียวกับเว็บ) แล้วฝังไว้ในโฟลเดอร์ `web\` ของ add-in
- หน้าเว็บแสดงผลด้วย WebView2 (ส่วนประกอบของ Windows 10/11) และ add-in **ตัดเน็ตสองชั้น** (ดูหัวข้อ "พิสูจน์ว่าไม่มีอะไรออกเน็ต") ลิงก์ออกเน็ตและหน้าต่าง popup ถูกปิดหมด ฟอนต์จาก Google ถูกตัดออกจากหน้าของ add-in ตอน build (ใช้ฟอนต์ของ Windows แทน)
- ปุ่มและตัวเลือกทั้งหมดอยู่บนแท็บ **MDPI** ของ ribbon (ดูหัวข้อ "ใช้งานจาก ribbon") แถบด้านขวาแสดงแค่ผลตรวจ
- ไฟล์ที่ตรวจจะถูก copy ไว้ชั่วคราวที่ `%LOCALAPPDATA%\MDPILayoutReviewer\inbox` ให้หน้าตรวจอ่าน แล้วลบทิ้งทันทีที่อ่านเสร็จ
- ปุ่ม Save บน ribbon (Word file with comments / .txt report) จะถามว่าจะเซฟไว้ที่ไหน แล้วถามว่าจะเปิดใน Word เลยไหม

โฟลเดอร์นี้ **ไม่กระทบเว็บ GitHub Pages**: เว็บสร้างจาก `src/` และ `data/` เท่านั้น และ workflow ข้ามการเปลี่ยนแปลงใน `vsto/`

## ต้องติดตั้งอะไรบ้าง (ครั้งเดียว)

| โปรแกรม | หมายเหตุ |
| --- | --- |
| Visual Studio 2022 (Community ก็ได้) | ใน Visual Studio Installer ติ๊ก workload **Office/SharePoint development** (มี VSTO) และ **.NET desktop development** |
| Node.js LTS (18 ขึ้นไป) | ใช้สร้างหน้าเว็บตัวตรวจตอน build |
| Git for Windows | ใช้ clone/pull repo |
| Word desktop (Microsoft 365 / 2016 ขึ้นไป) | |
| Microsoft Edge WebView2 Runtime | Windows 10/11 มีอยู่แล้วเกือบทุกเครื่อง |

## Build และทดสอบเอง

### วิธีที่ 1: ดับเบิลคลิก (ไม่ต้องเปิด Visual Studio)

1. ปิด Word
2. ดับเบิลคลิก `vsto\build.bat`
   - ครั้งแรกจะสร้างใบรับรองทดสอบ (self-signed) ให้อัตโนมัติ ผ่าน `make-test-cert.ps1`
   - เสร็จแล้วจะได้โฟลเดอร์ `vsto\dist\MDPILayoutReviewer\`
3. เข้าโฟลเดอร์นั้น ดับเบิลคลิก `install.bat`
   - Windows จะเด้งถามว่าจะติดตั้งใบรับรอง "MDPI Layout Reviewer (test)" ไหม ให้กด **Yes**
4. เปิด Word เปิดไฟล์ .docx จะมีแท็บ **MDPI** > กด **Check this document** ผลตรวจจะขึ้นในแถบด้านขวา

ถอนการติดตั้ง: ปิด Word แล้วดับเบิลคลิก `uninstall.bat` ในโฟลเดอร์เดียวกัน

### วิธีที่ 2: ใน Visual Studio (ใช้ตอนแก้โค้ด / debug)

1. รัน `powershell -ExecutionPolicy Bypass -File vsto\make-test-cert.ps1` หนึ่งครั้ง (ถ้ายังไม่เคยรัน build.bat)
2. เปิด `vsto\MdpiReviewerAddIn.sln` ใน Visual Studio 2022
3. กด **F5** Visual Studio จะเปิด Word พร้อม add-in ให้เอง (โหมด Debug เปิด DevTools ในแถบตรวจได้ด้วยคลิกขวา > Inspect)
4. ปิด Word เพื่อหยุด debug

> ถ้าเคย install.bat ไว้แล้ว และกด F5 ด้วย Word จะเห็น add-in สองตัว ให้ uninstall ตัวที่ติดตั้งก่อน

## ใช้งานจาก ribbon (แท็บ MDPI)

| กลุ่ม | ปุ่ม / ตัวเลือก | ทำอะไร |
| --- | --- | --- |
| Layout check | **Check this document** | ตรวจไฟล์ .docx ที่เปิดอยู่ทันที (ถ้ายังไม่เซฟจะถามก่อน) |
| | ช่องติ๊ก **Main text / References / Whole document** | เลือกส่วนที่จะตรวจ (ค่าเริ่มต้นติ๊กครบ เหมือนในเว็บ) |
| | **Check XML file...** | เลือกไฟล์ .xml มาตรวจตาม MDPI XML guideline (ไม่แก้ไฟล์ XML) |
| | **Save Word file with comments** | เซฟผลของการตรวจล่าสุด (ถ้าตรวจ XML ปุ่มจะเป็น Save the report (.txt)) กดได้เมื่อมีผลแล้ว |
| Content compare | ตัวเลือก **Compare**: Main text / References / XML to Word | เลือกแบบที่จะเทียบ |
| | **Compare with Original...** | Main text / References: ไฟล์ที่เปิดอยู่คือไฟล์ Done (หลังจัดหน้า) เลือกไฟล์ Original (ก่อนจัดหน้า) แล้วเทียบให้ทันที |
| | **Compare with XML...** | (โหมด XML to Word) ไฟล์ที่เปิดอยู่คือไฟล์ Word ที่ถูกต้อง เลือกไฟล์ .xml มาเทียบ |
| | **Save Original with comments** | เซฟผลการเทียบล่าสุดเป็นไฟล์ Word พร้อม comment |
| View | **Results pane** | เปิด/ปิดแถบผลตรวจด้านขวา |

ผลตรวจแยกตามหน้าต่าง Word: แต่ละไฟล์ที่เปิดมีแถบผลของตัวเอง และปุ่ม Save จะเซฟผลของหน้าต่างที่ใช้อยู่

## พิสูจน์ว่าไม่มีอะไรออกเน็ต

**ชั้นที่ 1: ตัวบล็อก request** (`ReviewerPane.cs`) ทุก request ของหน้าตรวจที่ไม่ใช่ `https://reviewer.local/` (โฟลเดอร์ `web\` ของ add-in) หรือ `https://inbox.reviewer.local/` (โฟลเดอร์ inbox ในเครื่อง) ถูกตอบกลับด้วย 403 จากในเครื่องทันที ไม่มีการส่งออกไป การเปลี่ยนหน้าไปเว็บอื่นและ popup ถูกยกเลิก

**ชั้นที่ 2: ตัด WebView2 ออกจากเน็ต** (`ReviewerPane.BrowserArguments`) ตอนเปิด WebView2 จะใส่ switch ให้ไม่มีชื่อเว็บไหน resolve ได้ (`--host-resolver-rules="MAP * ~NOTFOUND"`) และให้การเชื่อมต่อด้วย IP วิ่งไปที่ proxy ที่ไม่มีอยู่จริงในเครื่อง (`--proxy-server=http://127.0.0.1:9`) และปิดงานเบื้องหลังของ WebView2 เอง (update, sync, ping, SmartScreen) ต่อให้ชั้นที่ 1 พลาด ก็ยังออกเน็ตไม่ได้

**ตอน build** `offline-page.mjs` ลบ `<link>` ที่ชี้ออกเน็ต (Google Fonts) ออกจากหน้าของ add-in เพราะ `preconnect` จะเปิดการเชื่อมต่อไป Google ก่อนมี request ด้วยซ้ำ และ build จะ fail ถ้าหน้ายังมีอะไรที่โหลดจากเน็ตเอง

**ทดสอบเอง:** หลัง build รัน
```
powershell -ExecutionPolicy Bypass -File vsto\verify-offline.ps1
```
script จะเปิด WebView2 แบบเดียวกับ add-in (นอก Word) โหลดหน้าตรวจ สั่งให้หน้าพยายามต่อไป Google, Microsoft, 8.8.8.8 และ example.com แล้วนับการเชื่อมต่อ TCP/UDP ของ process WebView2 ชุดนั้น ทำ 3 รอบ:
1. ค่าแบบ add-in (สองชั้น): ต้องได้ 0 การเชื่อมต่อ
2. เฉพาะชั้นที่ 2 (ปิดตัวบล็อก): ต้องได้ 0 การเชื่อมต่อ และทุก request ล้มเหลว
3. รอบควบคุม (ไม่บล็อกอะไร): ต้องเห็นการเชื่อมต่อ เพื่อยืนยันว่าวิธีวัดใช้ได้จริง

จบด้วย `RESULT: PASS` หรือ `FAIL` ใช้ `-AddInFolder "%LOCALAPPDATA%\MDPILayoutReviewer\AddIn"` เพื่อทดสอบตัวที่ติดตั้งแล้วแทน

**ตรวจขณะใช้งานจริงใน Word:** เปิด Word กด Check this document แล้วรันใน PowerShell (ควรได้ว่างเปล่า):
```
$ids = (Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | ? CommandLine -like '*MDPILayoutReviewer*').ProcessId
Get-NetTCPConnection | ? { $ids -contains $_.OwningProcess -and $_.State -notin 'Bound','Listen' }
```

ขอบเขต: การพิสูจน์นี้ครอบคลุม add-in และหน้าตรวจ ตัว Word เองมีการต่อเน็ตของ Microsoft ตามปกติ (เช่น ลิขสิทธิ์ Office, OneDrive/AutoSave ถ้าไฟล์อยู่บน OneDrive) ซึ่ง add-in ไม่ได้ควบคุม ถ้าต้องการให้ไฟล์ไม่ออกจากเครื่องเลย ให้เก็บไฟล์ไว้ในโฟลเดอร์ปกติ ไม่ใช่ OneDrive/SharePoint

## แจกให้คนอื่นในบริษัท

ส่งโฟลเดอร์ `dist\MDPILayoutReviewer\` ทั้งโฟลเดอร์ (zip ก็ได้) ให้ผู้ใช้ดับเบิลคลิก `install.bat` เหมือน add-in VBA เดิม ไม่ต้องใช้สิทธิ์ admin
(ติดตั้งเฉพาะ user นั้น ที่ `%LOCALAPPDATA%\MDPILayoutReviewer\AddIn` และลงทะเบียนที่ `HKCU\Software\Microsoft\Office\Word\Addins\MdpiReviewerAddIn` ด้วย `LoadBehavior=3`)

ใบรับรองทดสอบใช้ได้สำหรับลองเท่านั้น ก่อนใช้จริงควรขอ **code-signing certificate ของบริษัท** จาก IT แล้ว:
1. import ใบรับรองนั้นเข้า Personal store ของเครื่องที่ build
2. แก้ thumbprint ใน `vsto\signing.props` เป็นของใบรับรองนั้น และ export `.cer` (ไม่มี private key) ไปทับ `vsto\cert\MdpiReviewer.cer`
3. ถ้าเป็นใบรับรองที่ IT ทำให้เครื่องในบริษัทเชื่อถืออยู่แล้ว ลบบรรทัด `certutil ... Root` ใน `installer\install.bat` ได้

ถ้าบริษัทอยากใช้ `VSTOInstaller.exe` แบบ add-in เดิม ก็ใช้กับไฟล์เดียวกันได้:
`"%CommonProgramFiles%\microsoft shared\VSTO\10.0\VSTOInstaller.exe" /i "<โฟลเดอร์>\AddIn\MdpiReviewerAddIn.vsto" /s`
(แบบ /s จะติดตั้งเงียบได้ก็ต่อเมื่อเครื่องเชื่อถือใบรับรองแล้ว)

## อัปเดตเมื่อตัวตรวจในเว็บเปลี่ยน

`git pull` แล้ว build ใหม่ (`build.bat`) และรัน `install.bat` อีกรอบ add-in จะได้ตัวตรวจเวอร์ชันเดียวกับ `src/` ล่าสุด

## ไฟล์ในโฟลเดอร์นี้

| ไฟล์ | หน้าที่ |
| --- | --- |
| `MdpiReviewerAddIn/ThisAddIn.cs` | เริ่ม add-in, แถบด้านข้างแยกต่อหน้าต่าง Word |
| `MdpiReviewerAddIn/ReviewerRibbon.cs` | แท็บ MDPI บน ribbon (ปุ่ม ตัวเลือก และสถานะเปิด/ปิดปุ่ม) |
| `MdpiReviewerAddIn/PageBridge.cs` | script ที่ add-in ใส่ในหน้าตรวจ: ให้ ribbon สั่งหน้าเว็บ และซ่อนฟอร์มให้แถบแสดงแค่ผล (ไม่แก้ `src/`) |
| `MdpiReviewerAddIn/ReviewerPane.cs` | WebView2, ตัวบล็อกเน็ต, ส่งไฟล์เข้าหน้าตรวจ, เซฟผล |
| `MdpiReviewerAddIn/AddInPaths.cs` | โฟลเดอร์ที่ใช้ (ที่ติดตั้ง, WebView2 profile, inbox) |
| `MdpiReviewerAddIn/ThisAddIn.Designer.*` | ไฟล์มาตรฐานของ VSTO |
| `offline-page.mjs` | ตอน build: ลบลิงก์ออกเน็ตจากหน้าของ add-in และ fail ถ้ายังเหลือ |
| `verify-offline.ps1` | ทดสอบว่า WebView2 ของ add-in ไม่เปิดการเชื่อมต่อเน็ตเลย |
| `make-test-cert.ps1` | สร้างใบรับรองทดสอบ + `signing.props` (ไม่ commit) |
| `build.bat` | build Release + ทำโฟลเดอร์ติดตั้ง `dist\` |
| `installer/install.bat`, `installer/uninstall.bat` | ติดตั้ง/ถอนสำหรับ user ปัจจุบัน |

`bin/`, `obj/`, `dist/`, ใบรับรอง (`*.pfx`, `*.cer`) และ `signing.props` ไม่ถูก commit (ดู `.gitignore`)
