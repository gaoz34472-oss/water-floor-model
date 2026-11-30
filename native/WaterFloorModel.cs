using System;
using System.IO;
using System.Diagnostics;
using System.Reflection;
using System.Text;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("水地暖模型")]
[assembly: AssemblyDescription("分房间热平衡、地暖管路与预算估算")]
[assembly: AssemblyVersion("3.5.0.0")]
[assembly: AssemblyFileVersion("3.5.0.0")]
class WaterFloorModel {
 const string Title="水地暖模型", Key=@"Software\Microsoft\Windows\CurrentVersion\Uninstall\WaterFloorModel";
 static string Exe {get{return Assembly.GetExecutingAssembly().Location;}}
 static string DefaultDir {get{return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),@"Programs\WaterFloorModel");}}
 static string DataDir {get{return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"WaterFloorModelData");}}
 static string[] Files={"WaterFloorModel.exe","index.html","使用说明.txt"};
 [STAThread] static int Main(string[] args) {
  Application.EnableVisualStyles();
  try {
   if(args.Length>0&&args[0]=="/cleanup")return Cleanup(args);
   if(args.Length>0&&args[0]=="/test-install") {Install(Path.GetFullPath(args[1]),false);return 0;}
   if(args.Length>0&&args[0]=="/test-verify") {Verify(Path.GetFullPath(args[1]));return 0;}
   if(args.Length>0&&args[0]=="/uninstall")return Uninstall();
   if(Path.GetFileNameWithoutExtension(Exe).IndexOf("Setup",StringComparison.OrdinalIgnoreCase)>=0){
    if(MessageBox.Show("安装水地暖模型 v3.5？\n\n安装位置："+DefaultDir+"\n将创建桌面及开始菜单快捷方式。",Title,MessageBoxButtons.OKCancel,MessageBoxIcon.Question)!=DialogResult.OK)return 0;
    Install(DefaultDir,true);
    if(MessageBox.Show("安装完成。现在打开模型？",Title,MessageBoxButtons.YesNo,MessageBoxIcon.Information)==DialogResult.Yes)Launch(DefaultDir);
    return 0;
   }
   Launch(Path.GetDirectoryName(Exe));return 0;
  } catch(Exception e){
   if(args.Length>0&&args[0].StartsWith("/test-")){File.WriteAllText(Path.Combine(Path.GetDirectoryName(Exe),"test-error.txt"),e.ToString());return 1;}
   MessageBox.Show(e.Message,Title,MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;
  }
 }
 static byte[] Resource(string name){using(Stream s=Assembly.GetExecutingAssembly().GetManifestResourceStream(name)){if(s==null)throw new Exception("安装资源缺失："+name);using(MemoryStream m=new MemoryStream()){s.CopyTo(m);return m.ToArray();}}}
 static void Install(string dir,bool register){
  Directory.CreateDirectory(dir);
  string target=Path.Combine(dir,Files[0]);
  if(!String.Equals(Path.GetFullPath(Exe),Path.GetFullPath(target),StringComparison.OrdinalIgnoreCase))File.Copy(Exe,target,true);
  File.WriteAllBytes(Path.Combine(dir,Files[1]),Resource("model.html"));
  File.WriteAllBytes(Path.Combine(dir,Files[2]),Resource("readme.txt"));
  Verify(dir);
  if(!register)return;
  Shortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),Title+".lnk"),target,"");
  string menu=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),Title);Directory.CreateDirectory(menu);
  Shortcut(Path.Combine(menu,Title+".lnk"),target,"");
  Shortcut(Path.Combine(menu,"卸载水地暖模型.lnk"),target,"/uninstall");
  using(RegistryKey k=Registry.CurrentUser.CreateSubKey(Key)){
   k.SetValue("DisplayName",Title);k.SetValue("DisplayVersion","3.5.0");k.SetValue("InstallLocation",dir);k.SetValue("DisplayIcon",target);
   k.SetValue("UninstallString","\""+target+"\" /uninstall");k.SetValue("NoModify",1);k.SetValue("NoRepair",1);k.SetValue("EstimatedSize",(int)(new FileInfo(target).Length/1024+new FileInfo(Path.Combine(dir,Files[1])).Length/1024));
  }
 }
 static void Verify(string dir){
  foreach(string f in Files)if(!File.Exists(Path.Combine(dir,f)))throw new Exception("文件缺失："+f);
  byte[] actual=File.ReadAllBytes(Path.Combine(dir,Files[1])),expected=Resource("model.html");
  if(actual.Length!=expected.Length)throw new Exception("界面文件长度不匹配");
  for(int i=0;i<actual.Length;i++)if(actual[i]!=expected[i])throw new Exception("界面文件校验失败");
 }
 static void Shortcut(string path,string target,string arguments){
  Type t=Type.GetTypeFromProgID("WScript.Shell");dynamic shell=Activator.CreateInstance(t);dynamic link=shell.CreateShortcut(path);link.TargetPath=target;link.Arguments=arguments;link.WorkingDirectory=Path.GetDirectoryName(target);link.Description=Title+" v3.5";link.IconLocation=target+",0";link.Save();
  System.Runtime.InteropServices.Marshal.FinalReleaseComObject(link);System.Runtime.InteropServices.Marshal.FinalReleaseComObject(shell);
 }
 static string Browser(){
  foreach(string name in new string[]{@"Microsoft\Edge\Application\msedge.exe",@"Google\Chrome\Application\chrome.exe"})
   foreach(Environment.SpecialFolder f in new Environment.SpecialFolder[]{Environment.SpecialFolder.ProgramFilesX86,Environment.SpecialFolder.ProgramFiles,Environment.SpecialFolder.LocalApplicationData}){
    string path=Path.Combine(Environment.GetFolderPath(f),name);if(File.Exists(path))return path;
   }
  throw new Exception("需要 Microsoft Edge 或 Google Chrome。请先安装其中一个浏览器，再打开水地暖模型。");
 }
 static void Launch(string dir){
  string html=Path.Combine(dir,"index.html");if(!File.Exists(html))throw new Exception("未找到界面文件，请重新运行安装包。");
  Directory.CreateDirectory(DataDir);
  string args="--app=\""+new Uri(html).AbsoluteUri+"\" --user-data-dir=\""+Path.Combine(DataDir,"BrowserProfile")+"\" --no-first-run --no-default-browser-check --window-size=1200,900";
  Process.Start(new ProcessStartInfo(Browser(),args){UseShellExecute=false,WorkingDirectory=dir});
 }
 static int Uninstall(){
  string dir=Path.GetDirectoryName(Exe);
  if(!String.Equals(Path.GetFullPath(dir),Path.GetFullPath(DefaultDir),StringComparison.OrdinalIgnoreCase))throw new Exception("请从正式安装目录的开始菜单运行卸载。");
  if(MessageBox.Show("卸载水地暖模型？\n已保存的用户参数将保留。",Title,MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return 0;
  string desktop=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),Title+".lnk"),menu=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),Title);
  if(File.Exists(desktop))File.Delete(desktop);
  foreach(string name in new string[]{Title+".lnk","卸载水地暖模型.lnk"}){string p=Path.Combine(menu,name);if(File.Exists(p))File.Delete(p);}
  if(Directory.Exists(menu)&&Directory.GetFileSystemEntries(menu).Length==0)Directory.Delete(menu);
  Registry.CurrentUser.DeleteSubKeyTree(Key,false);
  string temp=Path.Combine(Path.GetTempPath(),"WaterFloorModel-Uninstall-"+Guid.NewGuid().ToString("N")+".exe");File.Copy(Exe,temp);
  Process.Start(new ProcessStartInfo(temp,"/cleanup "+Process.GetCurrentProcess().Id+" \""+dir+"\""){UseShellExecute=false,WindowStyle=ProcessWindowStyle.Hidden});return 0;
 }
 static int Cleanup(string[] args){
  if(args.Length!=3||!String.Equals(Path.GetFullPath(args[2]),Path.GetFullPath(DefaultDir),StringComparison.OrdinalIgnoreCase))return 1;
  try{Process.GetProcessById(Int32.Parse(args[1])).WaitForExit(10000);}catch(ArgumentException){}
  foreach(string name in Files){string p=Path.Combine(DefaultDir,name);if(File.Exists(p))File.Delete(p);}
  if(Directory.Exists(DefaultDir)&&Directory.GetFileSystemEntries(DefaultDir).Length==0)Directory.Delete(DefaultDir);
  // Leave the small cleanup executable in Windows Temp; user project data is never removed.
  return 0;
 }
}
