using System.Diagnostics;
using System.Windows;
using System.Windows.Media;

namespace Glint.App;

public partial class MainWindow
{
    private bool dismissing;
    private int shellWidth, shellHeight;
    private double progress, startProgress;
    private readonly Stopwatch motionClock = new();
    private double motionTime;

    private void Dismiss()
    {
        if (exiting || dismissing || !IsVisible) return;
        CloseGlassPanel(focus: false);
        dismissing = true;
        StartMotion();
    }

    private void StopMotion()
    {
        CompositionTarget.Rendering -= RenderMotion;
        motionClock.Reset();
    }

    private void StartMotion()
    {
        StopMotion();
        startProgress = progress;
        if (!SystemParameters.ClientAreaAnimation || (dismissing && progress <= 0))
        {
            FinishMotion();
            return;
        }
        motionTime = 0;
        glass?.SetAnimating(true);
        motionClock.Start();
        CompositionTarget.Rendering += RenderMotion;
    }

    private void RenderMotion(object? sender, EventArgs e)
    {
        // A busy first layout should not skip the first visible frames.
        motionTime += Math.Min(32, motionClock.Elapsed.TotalMilliseconds);
        motionClock.Restart();
        double t = motionTime / (dismissing ? 215 : 460);
        if (t >= 1) { FinishMotion(); return; }

        // The damped spring settles around the island. Reversals start at the displayed frame.
        double value = dismissing
            ? startProgress * (1 - t * t * (3 - 2 * t))
            : 1 - (1 - startProgress) * Math.Exp(-7 * t) * (Math.Cos(10 * t) + .7 * Math.Sin(10 * t));
        DrawShell(value);
    }

    private void FinishMotion()
    {
        StopMotion();
        if (dismissing)
        {
            DrawShell(0);
            Hide();
            dismissing = false;
        }
        else DrawShell(1);
        glass?.SetAnimating(false);
    }

    private void DrawShell(double value)
    {
        progress = value;
        double amount = Math.Clamp(value, 0, 1);
        double reveal = Math.Clamp((amount - .10) / .90, 0, 1);
        double x = .17 + .83 * (1 - Math.Pow(1 - reveal, 1.55));
        double y = .055 + .945 * reveal;
        double scale = GetDpiForWindow(handle) / 96d;
        double width = shellWidth / scale, height = shellHeight / scale;
        double openingWidth = width * x, openingHeight = height * y;
        ShellClip.Rect = new Rect((width - openingWidth) / 2, (height - openingHeight) * .046,
            openingWidth, openingHeight);
        double fade = Math.Clamp((amount - .15) / .48, 0, 1);
        ShellRoot.Opacity = fade * fade * (3 - 2 * fade);
        ContentScale.ScaleX = ContentScale.ScaleY = .82 + .18 * value;
        ResultPanel.Opacity = Math.Clamp((amount - .26) / .74, 0, 1);
        IslandScale.ScaleX = .68 + .32 * value;
        IslandScale.ScaleY = .75 + .25 * value;
        Island.Opacity = Math.Clamp(amount * 9, 0, 1);

    }
}
