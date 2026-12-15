using Habla.Api.Data;
using Habla.Api.Models;

namespace Habla.Api.Services.Interfaces;

// Manages background PDF chunk slicing, Gemini linguistic sanitization, and LearnerProfile recalculation.
public interface IPdfIngestionService
{
    Guid StartImportJob(byte[] pdfBytes, string sourceName);
    PdfImportJobStatusDto? GetJobStatus(Guid jobId);
    Task RecalculateLearnerProfileAsync(AppDbContext db, CancellationToken ct = default);
}
