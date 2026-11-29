# MDPI Layout Reviewer: Word add-in (VSTO)

Add-in สำหรับ Word ที่เปิดตัวตรวจ MDPI Layout Reviewer **ตัวเดียวกับเว็บ** ไว้ในแถบด้านข้างของ Word
ทำงาน **offline ทั้งหมด** ไฟล์ต้นฉบับไม่ออกจากเครื่อง

- โค้ดตัวตรวจไม่ได้เขียนใหม่ ตอน build จะสร้างหน้า `index.html` จาก `../src` (คำสั่งเดียวกับเว็บ) แล้วฝังไว้ในโฟลเดอร์ `web\` ของ add-in
- หน้าเว็บแสดงผลด้วย WebView2 (ส่วนประกอบของ Windows 10/11) และ add-in **บล็อกทุก request** ที่ไม่ใช่ไฟล์ในเครื่อง (`https://reviewer.local/` และ `https://inbox.reviewer.local/`) ลิงก์ออกเน็ต ฟอนต์จาก Google และหน้าต่าง popup ถูกปิดหมด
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
| `make-test-cert.ps1` | สร้างใบรับรองทดสอบ + `signing.props` (ไม่ commit) |
| `build.bat` | build Release + ทำโฟลเดอร์ติดตั้ง `dist\` |
| `installer/install.bat`, `installer/uninstall.bat` | ติดตั้ง/ถอนสำหรับ user ปัจจุบัน |

`bin/`, `obj/`, `dist/`, ใบรับรอง (`*.pfx`, `*.cer`) และ `signing.props` ไม่ถูก commit (ดู `.gitignore`)
