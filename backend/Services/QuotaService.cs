using System.Globalization;
using Habla.Api.Configuration;
using Habla.Api.Data;
using Habla.Api.Data.Entities;
using Habla.Api.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Habla.Api.Services;

// SQLite-backed quota tracker for daily per-IP Sandbox turns and global daily TTS/LLM usage.
public sealed class QuotaService(
    AppDbContext db,
    IOptions<SandboxOptions> sandboxOptions) : IQuotaService
{
    private static readonly SemaphoreSlim WriteGate = new(1, 1);

    private readonly SandboxOptions _options = sandboxOptions.Value;

    public async Task<SandboxQuotaStatus> GetSandboxStatusAsync(string clientIp, CancellationToken ct = default)
    {
        var dateUtc = GetTodayUtc();

        var ipUsage = await db.SandboxIpDailyUsages
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.DateUtc == dateUtc && x.ClientIp == clientIp, ct);

        var dailyCounter = await db.DailyUsageCounters
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.DateUtc == dateUtc, ct);

        var turnsUsed = ipUsage?.TurnsUsed ?? 0;
        var remainingTurns = Math.Max(0, _options.MaxTurnsPerIpDaily - turnsUsed);
        var ttsCharsUsed = dailyCounter?.SandboxTtsChars ?? 0;
        var isTtsAvailable = ttsCharsUsed < _options.MaxDailyTtsChars;
        var isSandboxAvailable = remainingTurns > 0 && isTtsAvailable;

        return new SandboxQuotaStatus
        {
            RemainingTurns = remainingTurns,
            MaxTurnsPerDay = _options.MaxTurnsPerIpDaily,
            IsSandboxAvailable = isSandboxAvailable
        };
    }

    public async Task<bool> TryConsumeSandboxTurnAsync(string clientIp, CancellationToken ct = default)
    {
        await WriteGate.WaitAsync(ct);
        try
        {
            var dateUtc = GetTodayUtc();

            var dailyCounter = await db.DailyUsageCounters
                .AsNoTracking()
                .FirstOrDefaultAsync(x => x.DateUtc == dateUtc, ct);

            if ((dailyCounter?.SandboxTtsChars ?? 0) >= _options.MaxDailyTtsChars)
            {
                return false;
            }

            var ipUsage = await db.SandboxIpDailyUsages
                .FirstOrDefaultAsync(x => x.DateUtc == dateUtc && x.ClientIp == clientIp, ct);

            if (ipUsage is null)
            {
                if (_options.MaxTurnsPerIpDaily <= 0)
                {
                    return false;
                }

                db.SandboxIpDailyUsages.Add(new SandboxIpDailyUsage
                {
                    DateUtc = dateUtc,
                    ClientIp = clientIp,
                    TurnsUsed = 1
                });
            }
            else
            {
                if (ipUsage.TurnsUsed >= _options.MaxTurnsPerIpDaily)
                {
                    return false;
                }

                ipUsage.TurnsUsed++;
            }

            await db.SaveChangesAsync(ct);
            return true;
        }
        finally
        {
            WriteGate.Release();
        }
    }

    public async Task<bool> IsSandboxTtsAvailableAsync(CancellationToken ct = default)
    {
        await WriteGate.WaitAsync(ct);
        try
        {
            var dateUtc = GetTodayUtc();
            var dailyCounter = await db.DailyUsageCounters
                .AsNoTracking()
                .FirstOrDefaultAsync(x => x.DateUtc == dateUtc, ct);

            return (dailyCounter?.SandboxTtsChars ?? 0) < _options.MaxDailyTtsChars;
        }
        finally
        {
            WriteGate.Release();
        }
    }

    public async Task RecordTtsUsageAsync(int charCount, bool isOwner, CancellationToken ct = default)
    {
        if (charCount <= 0)
        {
            return;
        }

        await WriteGate.WaitAsync(ct);
        try
        {
            var counter = await GetOrCreateDailyCounterAsync(ct);
            if (isOwner)
            {
                counter.OwnerTtsChars += charCount;
            }
            else
            {
                counter.SandboxTtsChars += charCount;
            }

            await db.SaveChangesAsync(ct);
        }
        finally
        {
            WriteGate.Release();
        }
    }

    public async Task RecordGeminiCallAsync(CancellationToken ct = default)
    {
        await WriteGate.WaitAsync(ct);
        try
        {
            var counter = await GetOrCreateDailyCounterAsync(ct);
            counter.GeminiCallsCount++;
            await db.SaveChangesAsync(ct);
        }
        finally
        {
            WriteGate.Release();
        }
    }

    private async Task<DailyUsageCounter> GetOrCreateDailyCounterAsync(CancellationToken ct)
    {
        var dateUtc = GetTodayUtc();
        var counter = await db.DailyUsageCounters.FirstOrDefaultAsync(x => x.DateUtc == dateUtc, ct);
        if (counter is not null)
        {
            return counter;
        }

        counter = new DailyUsageCounter { DateUtc = dateUtc };
        db.DailyUsageCounters.Add(counter);
        return counter;
    }

    private static string GetTodayUtc()
    {
        return DateTime.UtcNow.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    }
}
