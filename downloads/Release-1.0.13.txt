# PaintPlus 1.0.13

This update changes Windows Setup. It keeps the 1.0.12 editor and original Mouse writing samples.

## Upgrading

1. Save your work. If the previous installer is stuck on **Error opening file for writing**, choose **Abort** to leave that installer.
2. Close every PaintPlus window. Run **PaintPlus-Setup-1.0.13-x64.exe** and use your existing installation folder.
3. If a file is still in use, the new Setup shows the file name and Windows error code before replacing files. Close the other window and click **Retry**. If the message persists, click **Cancel**, restart Windows and run Setup again before opening PaintPlus.

Setup waits briefly for processes to finish closing, then checks whether it can open the installed files for writing without changing them. Retry starts those checks again from the first file. Setup never forcibly closes an editor. The file extraction dialog no longer offers the option to skip an application file.

If the folder still blocks writes after a restart, check the permissions for the indicated file or try the portable build. The portable app runs without replacing your existing installation.

The installer and portable app are unsigned.
