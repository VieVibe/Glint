using System.Windows;
using Glint.Core;

namespace Glint.App;

public partial class MainWindow
{
    private Glass? glass;
    private bool glassChanged;

    private void OnGlassSettings(object sender, RoutedEventArgs e)
    {
        Transparency.Maximum = UserSettings.MaxTransparency;
        Transparency.Value = settings.GlassTransparency;
        BlurStrength.Value = settings.BlurStrength;
        if (glass?.Available != true)
            GlassHint.Text = "系统透明效果不可用。启用 Windows 透明效果并重启轻启后生效。";
        GlassPanel.Visibility = Visibility.Visible;
        Dispatcher.BeginInvoke(System.Windows.Threading.DispatcherPriority.Input, () =>
        {
            if (GlassPanel.IsVisible) Transparency.Focus();
        });
    }

    private void OnTransparencyChanged(object sender, RoutedPropertyChangedEventArgs<double> e)
    {
        if (GlassPanel?.IsVisible != true) return;
        settings.GlassTransparency = (int)Math.Round(e.NewValue);
        glass?.Update();
        glassChanged = true;
    }

    private void OnBlurStrengthChanged(object sender, RoutedPropertyChangedEventArgs<double> e)
    {
        if (GlassPanel?.IsVisible != true) return;
        settings.BlurStrength = (int)Math.Round(e.NewValue);
        glass?.Update();
        glassChanged = true;
    }

    private void OnGlassReset(object sender, RoutedEventArgs e)
    {
        Transparency.Value = UserSettings.DefaultTransparency;
        BlurStrength.Value = UserSettings.DefaultBlur;
    }

    private void OnGlassDone(object sender, RoutedEventArgs e) => CloseGlassPanel();

    private void CloseGlassPanel(bool focus = true)
    {
        if (GlassPanel.Visibility != Visibility.Visible) return;
        GlassPanel.Visibility = Visibility.Collapsed;
        if (glassChanged && SaveSettings()) glassChanged = false;
        if (focus) SearchBox.Focus();
    }
}
