using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using Calendar = System.Windows.Controls.Calendar;

namespace DeskStacks {
 public partial class Panel {
  public class CountdownItem {
   public string title {get;set;}
   public string date {get;set;}
  }
  Window countdownEditor;
  double countdownOffset;
  static readonly string[] countdownFormats={"yyyy-M-d","yyyy/M/d","yyyy.M.d","yyyy年M月d日"};

  internal static DateTime? CountdownDate(string input){
   DateTime day;
   return DateTime.TryParseExact((input??"").Trim(),countdownFormats,CultureInfo.InvariantCulture,
     DateTimeStyles.None,out day)?day.Date:(DateTime?)null;
  }
  // Compare local calendar dates, independent of the time of day and DST.
  internal static string CountdownLabel(DateTime target,DateTime today){
   int n=(target.Date-today.Date).Days;
   return n==0?"今天":n<0?"已过 "+(-n)+" 天":"还有 "+n+" 天";
  }
  internal static List<CountdownItem> OrderedCountdowns(IEnumerable<CountdownItem> entries,DateTime today){
   return (entries??Enumerable.Empty<CountdownItem>()).Where(x=>x!=null)
    .Select(x=>new {item=x,days=(CountdownDate(x.date)-today.Date)?.Days})
    .OrderBy(x=>!x.days.HasValue?2:x.days.Value<0?1:0)
    .ThenBy(x=>Math.Abs(x.days??0)).Select(x=>x.item).ToList();
  }
  Border CountdownRow(CountdownItem item,DateTime today,bool featured,bool narrow){
   var date=CountdownDate(item.date);
   bool past=date.HasValue&&date.Value<today;
   string title=string.IsNullOrWhiteSpace(item.title)?"未命名事项":item.title;
   string label=date.HasValue?CountdownLabel(date.Value,today):"请修正日期";
   string ink=past?calMuted:date==today?"#944210":teal;
   var row=new DockPanel();
   var value=Txt(label,featured&&!narrow?18:narrow?12:14,ink,true);
   value.Margin=new Thickness(6,0,0,0);
   var details=new StackPanel{VerticalAlignment=VerticalAlignment.Center};
   bool stack=narrow&&label.Length>8;
   if(!stack){DockPanel.SetDock(value,Dock.Right);row.Children.Add(value);}
   details.Children.Add(TwoLines(title,featured&&!narrow?15:13,past?calMuted:dark,2,true));
   var day=Txt(date.HasValue?IsoDay(date.Value)+(narrow?"":"  "+WeekLabel(date.Value)):item.date??"—",11.5,calMuted);
   day.Margin=new Thickness(0,3,0,0);details.Children.Add(day);
   if(stack){value.Margin=new Thickness(0,3,0,0);details.Children.Add(value);}
   row.Children.Add(details);
   var tile=DashTile(row,narrow?7:featured?12:9,date==today?"#98FFF0D9":featured?"#90D9FBF4":"#68FFFFFF",11);
   tile.Margin=new Thickness(0,0,2,6);
   string hint=title+"\n"+day.Text+" · "+label+"\n单击编辑或删除";
   LabelFor(tile,hint);
   Tappable(tile,()=>Later(()=>EditCountdown(item)),hint);
   return tile;
  }
  FrameworkElement CountdownView(Surface s,double w,double h){
   ReadLens();
   bool narrow=w<285;
   var root=new DockPanel();
   var addText=Txt(narrow?"＋":"＋ 添加",narrow?17:12.5,teal,true);
   addText.HorizontalAlignment=HorizontalAlignment.Center;
   var add=Sheet(addText,"#88D8FBF3",0,8);
   add.Height=27;add.Width=narrow?32:66;
   Action create=()=>Later(()=>EditCountdown());
   LabelFor(add,"添加倒计时");Tappable(add,create,"添加倒计时");
   var head=CardHeading(3,add,narrow);root.Children.Add(head);
   var today=DateTime.Today;
   var items=OrderedCountdowns(lens.countdowns,today);
   var list=new StackPanel();
   if(items.Count==0){
    var empty=new StackPanel();
    var action=Txt("添加第一个倒计时",narrow?13:15,teal,true);
    action.HorizontalAlignment=HorizontalAlignment.Center;
    empty.Children.Add(action);
    if(h>158){
     var tip=Txt("选择事项和目标日期",12,calMuted);
     tip.Margin=new Thickness(0,5,0,0);tip.HorizontalAlignment=HorizontalAlignment.Center;
     empty.Children.Add(tip);
    }
    var pane=DashTile(empty,12,"#65FFFFFF",11);
    Tappable(pane,create,"添加倒计时");list.Children.Add(pane);
   }
   bool previous=false;
   foreach(var item in items){
    var date=CountdownDate(item.date);
    bool past=date.HasValue&&date.Value<today;
    if(past&&!previous){
     var section=Txt("已到期",12,calMuted,true);section.Margin=new Thickness(4,4,0,7);
     list.Children.Add(section);previous=true;
    }
    list.Children.Add(CountdownRow(item,today,item==items[0]&&date.HasValue&&!past&&h>=195,narrow));
   }
   var viewer=new ScrollViewer{Content=list,VerticalScrollBarVisibility=ScrollBarVisibility.Auto,
    HorizontalScrollBarVisibility=ScrollBarVisibility.Disabled,CanContentScroll=false,
    Focusable=false,Background=Brushes.Transparent,Padding=new Thickness(0)};
   root.Children.Add(viewer);s.Viewport=viewer;
   if(countdownOffset>0)viewer.ScrollToVerticalOffset(countdownOffset);
   viewer.ScrollChanged+=(o,e)=>{if(s.Viewport==viewer&&viewer.ViewportHeight>0)countdownOffset=viewer.VerticalOffset;};
   s.OnWheel=d=>{if(d!=0)viewer.ScrollToVerticalOffset(Clamp(viewer.VerticalOffset-d*54/120d,0,viewer.ScrollableHeight));};
   return Dress(new Border{Child=root,ClipToBounds=true},head,3,s);
  }

  // A fresh JSON read creates new objects. Never replace a row by its old list index.
  internal static int FindCountdown(List<CountdownItem> rows,CountdownItem item,string title,string date){
   if(item==null||rows==null)return -1;
   int found=-1;
   for(int i=0;i<rows.Count;i++){
    var row=rows[i];
    if(row==null||row.title!=title||row.date!=date)continue;
    if(ReferenceEquals(row,item))return i;
    found=found==-1?i:-2;
   }
   return found;
  }
  string CommitCountdown(CountdownItem item,string oldTitle,string oldDate,CountdownItem replacement){
   ReadLens();
   var original=lens;var oldList=lens.countdowns;
   bool wasVisible=lens.countdownVisible;
   var next=new List<CountdownItem>(oldList??Enumerable.Empty<CountdownItem>());
   if(item==null)next.Add(replacement);
   else {
    int index=FindCountdown(next,item,oldTitle,oldDate);
    if(index<0)return "该事项已更改，请关闭后重新打开。";
    if(replacement==null)next.RemoveAt(index);else next[index]=replacement;
   }
   lens.countdowns=next;lens.countdownVisible=true;
   if(!SaveLens()||!ReferenceEquals(lens,original)){
    original.countdowns=oldList;original.countdownVisible=wasVisible;
    ReadLens(true);
    return "保存未完成，请检查设置文件后重试。";
   }
   countdownOffset=0;
   Later(ScheduleBoard);
   return null;
  }

  // Desktop surfaces cannot accept keyboard focus. Use a regular, single-instance
  // WPF window so the IME, calendar and tab navigation work independently.
  void EditCountdown(CountdownItem item=null,DateTime? date=null,string title=null){
   if(countdownEditor!=null){
    if(countdownEditor.WindowState==WindowState.Minimized)countdownEditor.WindowState=WindowState.Normal;
    countdownEditor.Activate();return;
   }
   string oldTitle=item?.title,oldDate=item?.date;
   var form=new StackPanel{Margin=new Thickness(22,19,22,20)};
   var dialog=new Window{
    Title=item==null?"添加倒计时":"编辑倒计时",Content=form,Width=386,SizeToContent=SizeToContent.Height,
    WindowStartupLocation=WindowStartupLocation.CenterScreen,ResizeMode=ResizeMode.NoResize,
    ShowInTaskbar=true,UseLayoutRounding=true,Background=BoardInk("#F5F8FC"),
    FontFamily=new FontFamily("Microsoft YaHei UI"),FontSize=14,
    Language=System.Windows.Markup.XmlLanguage.GetLanguage("zh-CN")
   };
   TextBox Input(string label,string value,int maxLength){
    var caption=Txt(label,13,dark,true);caption.Margin=new Thickness(0,0,0,6);form.Children.Add(caption);
    var input=new TextBox{Text=value??"",MaxLength=maxLength,VerticalContentAlignment=VerticalAlignment.Center,
     Height=36,Padding=new Thickness(7,1,7,1),Background=Brushes.White,Foreground=BoardInk(dark),BorderBrush=BoardInk("#A5B9CA")};
    LabelFor(input,label);return input;
   }
   Button Choice(string caption,Action action,string color=dark){
    var button=new Button{Content=caption,MinWidth=64,Height=32,Padding=new Thickness(9,2,9,2),
     Margin=new Thickness(7,0,0,0),Cursor=Cursors.Hand,Background=Brushes.White,
     BorderBrush=BoardInk("#BACAD5"),Foreground=BoardInk(color)};
    button.Click+=(o,e)=>action();return button;
   }
   var name=Input("事项",oldTitle??title,120);
   InputMethod.SetIsInputMethodEnabled(name,true);
   name.Margin=new Thickness(0,0,0,14);form.Children.Add(name);
   var inputDate=Input("目标日期",item==null?IsoDay(date??DateTime.Today):oldDate,20);
   var when=new DockPanel();
   var calendar=new Calendar{Visibility=Visibility.Collapsed,FirstDayOfWeek=DayOfWeek.Monday,
    HorizontalAlignment=HorizontalAlignment.Center,Margin=new Thickness(0,7,0,2)};
   bool updating=false;
   var choose=Choice("选日期",()=>{
    if(calendar.IsVisible){calendar.Visibility=Visibility.Collapsed;return;}
    updating=true;
    calendar.SelectedDate=CountdownDate(inputDate.Text);
    calendar.DisplayDate=calendar.SelectedDate??DateTime.Today;
    updating=false;
    calendar.Visibility=Visibility.Visible;
   },teal);
   choose.Height=36;DockPanel.SetDock(choose,Dock.Right);when.Children.Add(choose);
   when.Children.Add(inputDate);form.Children.Add(when);form.Children.Add(calendar);
   var message=Txt("",12,calMuted);message.Margin=new Thickness(0,8,0,14);message.TextWrapping=TextWrapping.Wrap;
   form.Children.Add(message);
   void Error(string text){message.Foreground=BoardInk("#A73715");message.Text=text;}
   void Hint(){
    var target=CountdownDate(inputDate.Text);
    message.Foreground=BoardInk(calMuted);
    message.Text=target.HasValue?WeekLabel(target.Value)+"  ·  "+CountdownLabel(target.Value,DateTime.Today):"日期格式为 年-月-日";
   }
   inputDate.TextChanged+=(o,e)=>Hint();Hint();
   calendar.SelectedDatesChanged+=(o,e)=>{
    if(updating||!calendar.SelectedDate.HasValue)return;
    inputDate.Text=IsoDay(calendar.SelectedDate.Value);
    calendar.Visibility=Visibility.Collapsed;inputDate.Focus();
   };
   void Store(CountdownItem replacement){
    string error=CommitCountdown(item,oldTitle,oldDate,replacement);
    if(error==null)dialog.Close();else Error(error);
   }
   void Save(){
    var text=name.Text.Trim();
    if(text.Length==0||text.Length>120){Error("请输入 1 至 120 个字符的事项名称。");name.Focus();return;}
    var target=CountdownDate(inputDate.Text);
    if(!target.HasValue){Error("请输入有效日期，或点「选日期」从日历选择。");inputDate.Focus();return;}
    Store(new CountdownItem{title=text,date=IsoDay(target.Value)});
   }
   var footer=new DockPanel();
   if(item!=null){
    var remove=Choice("删除",()=>{
     if(MessageBox.Show(dialog,"确定删除这条倒计时吗？","删除倒计时",MessageBoxButton.YesNo,
       MessageBoxImage.Question,MessageBoxResult.No)==MessageBoxResult.Yes)Store(null);
    },"#A73715");
    remove.Margin=new Thickness(0);footer.Children.Add(remove);
   }
   var actions=new StackPanel{Orientation=Orientation.Horizontal,HorizontalAlignment=HorizontalAlignment.Right};
   actions.Children.Add(Choice("取消",dialog.Close));
   var save=Choice("保存",Save,teal);save.FontWeight=FontWeights.SemiBold;
   save.Background=BoardInk("#DAF6EF");save.BorderBrush=BoardInk("#74C1AD");actions.Children.Add(save);
   footer.Children.Add(actions);form.Children.Add(footer);
   dialog.KeyDown+=(o,e)=>{
    if(e.Key==Key.Escape){e.Handled=true;if(calendar.IsVisible)calendar.Visibility=Visibility.Collapsed;else dialog.Close();}
    if(e.Key==Key.S&&Keyboard.Modifiers==ModifierKeys.Control){e.Handled=true;Save();}
   };
   dialog.Closed+=(o,e)=>countdownEditor=null;
   dialog.ContentRendered+=(o,e)=>{name.Focus();name.SelectAll();};
   countdownEditor=dialog;dialog.Show();dialog.Activate();
  }
 }
}
