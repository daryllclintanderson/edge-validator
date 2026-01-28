using System;
using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using Microsoft.Win32;

namespace EdgeValidator
{
    public partial class MainWindow : Window
    {
        public MainWindow()
        {
            InitializeComponent();
        }

        private void BrowseButton_Click(object sender, RoutedEventArgs e)
        {
            var dialog = new OpenFolderDialog
            {
                Title = "Select Swift Project Folder"
            };

            if (dialog.ShowDialog() == true)
            {
                ValidateProject(dialog.FolderName);
            }
        }

        private void DropZone_Click(object sender, System.Windows.Input.MouseButtonEventArgs e)
        {
            BrowseButton_Click(sender, e);
        }

        private void Window_DragOver(object sender, DragEventArgs e)
        {
            if (e.Data.GetDataPresent(DataFormats.FileDrop))
            {
                e.Effects = DragDropEffects.Copy;
                DropZone.BorderBrush = new SolidColorBrush((Color)ColorConverter.ConvertFromString("#89B4FA"));
            }
            else
            {
                e.Effects = DragDropEffects.None;
            }
            e.Handled = true;
        }

        private void Window_Drop(object sender, DragEventArgs e)
        {
            DropZone.BorderBrush = new SolidColorBrush((Color)ColorConverter.ConvertFromString("#45475A"));
            
            if (e.Data.GetDataPresent(DataFormats.FileDrop))
            {
                string[] files = (string[])e.Data.GetData(DataFormats.FileDrop);
                if (files.Length > 0 && Directory.Exists(files[0]))
                {
                    ValidateProject(files[0]);
                }
            }
        }

        private async void ValidateProject(string projectPath)
        {
            LoadingOverlay.Visibility = Visibility.Visible;
            DropZone.Visibility = Visibility.Collapsed;
            ResultsPanel.Visibility = Visibility.Collapsed;

            try
            {
                // Find the CLI executable
                string cliPath = FindCliPath();
                if (string.IsNullOrEmpty(cliPath))
                {
                    MessageBox.Show("Could not find edge-validator.exe. Please ensure it's installed.", 
                                    "Error", MessageBoxButton.OK, MessageBoxImage.Error);
                    LoadingOverlay.Visibility = Visibility.Collapsed;
                    DropZone.Visibility = Visibility.Visible;
                    return;
                }

                var startInfo = new ProcessStartInfo
                {
                    FileName = cliPath,
                    Arguments = $"\"{projectPath}\" --json",
                    UseShellExecute = false,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true,
                    CreateNoWindow = true
                };

                using var process = new Process { StartInfo = startInfo };
                process.Start();
                
                string output = await process.StandardOutput.ReadToEndAsync();
                string error = await process.StandardError.ReadToEndAsync();
                
                await process.WaitForExitAsync();

                LoadingOverlay.Visibility = Visibility.Collapsed;

                if (!string.IsNullOrWhiteSpace(output))
                {
                    DisplayResults(projectPath, output);
                }
                else
                {
                    MessageBox.Show($"Error analyzing project:\n{error}", "Error", 
                                    MessageBoxButton.OK, MessageBoxImage.Error);
                    DropZone.Visibility = Visibility.Visible;
                }
            }
            catch (Exception ex)
            {
                LoadingOverlay.Visibility = Visibility.Collapsed;
                DropZone.Visibility = Visibility.Visible;
                MessageBox.Show($"Error: {ex.Message}", "Error", MessageBoxButton.OK, MessageBoxImage.Error);
            }
        }

        private string FindCliPath()
        {
            // Check common locations
            string[] possiblePaths = {
                Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "edge-validator.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), 
                            "EdgeValidator", "edge-validator.exe"),
                "edge-validator.exe" // In PATH
            };

            foreach (var path in possiblePaths)
            {
                if (File.Exists(path)) return path;
            }

            // Try to find in PATH
            var envPath = Environment.GetEnvironmentVariable("PATH");
            if (envPath != null)
            {
                foreach (var dir in envPath.Split(Path.PathSeparator))
                {
                    var fullPath = Path.Combine(dir, "edge-validator.exe");
                    if (File.Exists(fullPath)) return fullPath;
                }
            }

            return null;
        }

        private void DisplayResults(string projectPath, string jsonOutput)
        {
            try
            {
                using var doc = JsonDocument.Parse(jsonOutput);
                var root = doc.RootElement;

                ProjectPathText.Text = $"📂 {projectPath}";

                // Status
                var errors = root.GetProperty("summary").GetProperty("errors").GetInt32();
                var warnings = root.GetProperty("summary").GetProperty("warnings").GetInt32();
                bool passed = errors == 0;

                StatusBanner.Background = passed 
                    ? new SolidColorBrush((Color)ColorConverter.ConvertFromString("#1AA6E3A1"))
                    : new SolidColorBrush((Color)ColorConverter.ConvertFromString("#1AF38BA8"));
                StatusBanner.BorderBrush = passed
                    ? new SolidColorBrush((Color)ColorConverter.ConvertFromString("#A6E3A1"))
                    : new SolidColorBrush((Color)ColorConverter.ConvertFromString("#F38BA8"));
                StatusBanner.BorderThickness = new Thickness(1);
                StatusText.Text = passed ? "✅ All Checks Passed!" : "❌ Compatibility Issues Found";
                StatusText.Foreground = passed
                    ? new SolidColorBrush((Color)ColorConverter.ConvertFromString("#A6E3A1"))
                    : new SolidColorBrush((Color)ColorConverter.ConvertFromString("#F38BA8"));

                // Summary values
                var projectInfo = root.GetProperty("project");
                DeclaredVersion.Text = projectInfo.TryGetProperty("min_macos", out var minMac) 
                    ? minMac.GetString() ?? "Unknown" : "Unknown";
                RequiredVersion.Text = root.GetProperty("summary").GetProperty("required_macos").GetString() ?? "Unknown";
                ErrorCount.Text = errors.ToString();
                WarningCount.Text = warnings.ToString();

                // Issues list
                IssuesList.Items.Clear();
                if (root.TryGetProperty("unguarded_apis", out var apis))
                {
                    foreach (var api in apis.EnumerateArray())
                    {
                        var issuePanel = new StackPanel { Margin = new Thickness(0, 0, 0, 10) };
                        
                        var border = new Border
                        {
                            BorderThickness = new Thickness(3, 0, 0, 0),
                            BorderBrush = new SolidColorBrush((Color)ColorConverter.ConvertFromString("#F9E2AF")),
                            Padding = new Thickness(15, 10, 15, 10),
                            Background = new SolidColorBrush((Color)ColorConverter.ConvertFromString("#252538"))
                        };

                        var content = new StackPanel();
                        
                        var headerText = new TextBlock
                        {
                            Foreground = new SolidColorBrush((Color)ColorConverter.ConvertFromString("#CDD6F4"))
                        };
                        headerText.Inlines.Add(new System.Windows.Documents.Run($"Line {api.GetProperty("line").GetInt32()}: ") 
                            { Foreground = new SolidColorBrush((Color)ColorConverter.ConvertFromString("#A6ADC8")) });
                        headerText.Inlines.Add(new System.Windows.Documents.Run(api.GetProperty("symbol").GetString()) 
                            { FontWeight = FontWeights.Bold, Foreground = new SolidColorBrush((Color)ColorConverter.ConvertFromString("#89B4FA")) });
                        headerText.Inlines.Add(new System.Windows.Documents.Run($" requires macOS {api.GetProperty("required_version").GetString()}") 
                            { Foreground = new SolidColorBrush((Color)ColorConverter.ConvertFromString("#CBA6F7")) });
                        content.Children.Add(headerText);

                        if (api.TryGetProperty("fix_suggestion", out var fix))
                        {
                            var fixText = new TextBlock
                            {
                                Text = $"💡 Fix: {fix.GetProperty("fallback").GetString()}",
                                Foreground = new SolidColorBrush((Color)ColorConverter.ConvertFromString("#A6E3A1")),
                                Margin = new Thickness(0, 5, 0, 0),
                                FontSize = 12
                            };
                            content.Children.Add(fixText);
                        }

                        border.Child = content;
                        issuePanel.Children.Add(border);
                        IssuesList.Items.Add(issuePanel);
                    }
                }

                if (IssuesList.Items.Count == 0)
                {
                    IssuesList.Items.Add(new TextBlock
                    {
                        Text = "No issues found! 🎉",
                        Foreground = new SolidColorBrush((Color)ColorConverter.ConvertFromString("#A6E3A1")),
                        HorizontalAlignment = HorizontalAlignment.Center,
                        FontSize = 16
                    });
                }

                ResultsPanel.Visibility = Visibility.Visible;
            }
            catch (Exception ex)
            {
                MessageBox.Show($"Error parsing results: {ex.Message}", "Error", 
                                MessageBoxButton.OK, MessageBoxImage.Error);
                DropZone.Visibility = Visibility.Visible;
            }
        }

        private void NewScan_Click(object sender, RoutedEventArgs e)
        {
            ResultsPanel.Visibility = Visibility.Collapsed;
            DropZone.Visibility = Visibility.Visible;
        }
    }
}


// Patent Pending, Owner Daryll Clint Anderson
