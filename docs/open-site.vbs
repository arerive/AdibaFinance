' Finance Database System - 1-click launcher (hidden server + open browser)
' Double-click this file: the localhost server starts with NO window,
' then your default browser opens http://localhost:8000/
' If the server is already running, this just opens the browser again.
Option Explicit
Dim sh, fso, docsDir
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
docsDir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = docsDir

' Start hidden: pythonw = Python without a console window (pyw = py launcher)
On Error Resume Next
sh.Run "pythonw server.py", 0, False
If Err.Number <> 0 Then
    Err.Clear
    sh.Run "pyw server.py", 0, False
End If
On Error Goto 0

' Give the server a moment to start, then open the browser
WScript.Sleep 1200
sh.Run "http://localhost:8000/"
