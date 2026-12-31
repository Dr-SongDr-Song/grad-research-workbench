using System.Collections.Generic;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace DeskStacks {
 public partial class Panel {
    AppIcons appIcons;
    void QueueIcon(Item entry,Image view=null){
        if(test||closed||ending||!AppIcons.Supports(entry))return;
        if(appIcons==null)appIcons=new AppIcons(W.Dispatcher);
        appIcons.Request(entry,view);
    }

    // File tiles, management rows and the type browser all use Explorer's icons.
    // The off-screen sample renderer only asks for file associations, since
    // the example filenames do not exist on the user's desktop.
    readonly Dictionary<string,BitmapSource> sampleIcons=new Dictionary<string,BitmapSource>();
    FrameworkElement FileIcon(Item entry,double size){
        var view=new Image{Width=size,Height=size,Stretch=Stretch.Uniform,
            HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Center};
        RenderOptions.SetBitmapScalingMode(view,BitmapScalingMode.HighQuality);
        if(test){
            string key=entry.Folder?"folder":entry.Ext??"";
            BitmapSource image;
            if(!sampleIcons.TryGetValue(key,out image)){
                image=ShellArt.TypeIcon(entry.Ext,entry.Folder);
                sampleIcons[key]=image;
            }
            view.Source=image;
        }else QueueIcon(entry,view);
        return view;
    }
 }
}
