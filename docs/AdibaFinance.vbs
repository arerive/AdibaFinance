' Finance Database System - 1-click launcher (hidden server + open browser)
' Double-click: the localhost server starts with NO window, then your
' default browser opens http://localhost:8000/
' On a brand-new PC without Python 3, this hands over to AdibaFinance.bat,
' which installs Python 3 automatically (one time) and opens the site.
' If the server is already running, this just opens the browser again.
Option Explicit
Dim sh, fso, docsDir, launched
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
docsDir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = docsDir
launched = False

' Start hidden: pyw = py launcher without a window, pythonw = Python directly
On Error Resume Next
sh.Run "pyw -3 server.py", 0, False
If Err.Number = 0 Then launched = True
If Not launched Then
    Err.Clear
    sh.Run "pythonw server.py", 0, False
    If Err.Number = 0 Then launched = True
End If
On Error Goto 0

If launched Then
    ' Give the server a moment to start, then open the browser
    WScript.Sleep 1200
    sh.Run "http://localhost:8000/"
Else
    ' No Python found: run the bootstrap (visible, installs Python, opens site)
    sh.Run "cmd /c AdibaFinance.bat", 1, False
End If
