using System.Globalization;
using Habla.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Habla.Api.Services;

// Periodic background job pruning operational IP quotas, usage counters, expired sessions, and stale weak spots older than 14 days.
public sealed class DatabaseRetentionService(
    IServiceScopeFactory scopeFactory,
    ILogger<DatabaseRetentionService> logger) : BackgroundService
{
    private static readonly TimeSpan RetentionPeriod = TimeSpan.FromDays(14);
    private static readonly TimeSpan InitialDelay = TimeSpan.FromSeconds(10);
    private static readonly TimeSpan SweepInterval = TimeSpan.FromHours(12);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(InitialDelay, stoppingToken);
            await RunCleanupSafelyAsync(stoppingToken);

            using var timer = new PeriodicTimer(SweepInterval);
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                await RunCleanupSafelyAsync(stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // Normal graceful shutdown.
        }
    }

    public async Task<RetentionCleanupResult> RunCleanupOnceAsync(CancellationToken ct = default)
    {
        var cutoffUtc = DateTime.UtcNow.Subtract(RetentionPeriod);
        var cutoffDateUtc = cutoffUtc.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var deletedIpRows = await db.SandboxIpDailyUsages
            .Where(x => string.Compare(x.DateUtc, cutoffDateUtc) < 0)
            .ExecuteDeleteAsync(ct);

        var deletedUsageRows = await db.DailyUsageCounters
            .Where(x => string.Compare(x.DateUtc, cutoffDateUtc) < 0)
            .ExecuteDeleteAsync(ct);

        var deletedWeakSpots = await db.WeakSpots
            .Where(x => x.LastSeenAt < cutoffUtc)
            .ExecuteDeleteAsync(ct);

        // Deleting expired sessions cascades cleanly to their Messages rows.
        var deletedSessions = await db.Sessions
            .Where(x => x.CreatedAt < cutoffUtc)
            .ExecuteDeleteAsync(ct);

        return new RetentionCleanupResult(deletedIpRows, deletedUsageRows, deletedWeakSpots, deletedSessions);
    }

    private async Task RunCleanupSafelyAsync(CancellationToken ct)
    {
        try
        {
            var result = await RunCleanupOnceAsync(ct);
            if (result.TotalDeleted > 0 && logger.IsEnabled(LogLevel.Information))
            {
                logger.LogInformation(
                    "14-day retention cleanup removed {IpRows} IP quota rows, {UsageRows} usage counters, {WeakSpots} weak spots, and {Sessions} expired sessions.",
                    result.DeletedIpRows,
                    result.DeletedUsageRows,
                    result.DeletedWeakSpots,
                    result.DeletedSessions);
            }
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            // Normal graceful shutdown.
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "14-day SQLite retention cleanup encountered a transient error.");
        }
    }
}

public sealed record RetentionCleanupResult(
    int DeletedIpRows,
    int DeletedUsageRows,
    int DeletedWeakSpots,
    int DeletedSessions)
{
    public int TotalDeleted => DeletedIpRows + DeletedUsageRows + DeletedWeakSpots + DeletedSessions;
}
