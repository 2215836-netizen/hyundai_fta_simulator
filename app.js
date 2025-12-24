const { useState, useEffect, useRef } = React;

const App = () => {
    const [loading, setLoading] = useState(true);
    const [bomData, setBomData] = useState([]);
    const [summary, setSummary] = useState({ rvc: 0, status: 'N/A', costImpact: 0, fob: 0, vnm: 0 });
    const [suggestions, setSuggestions] = useState([]);
    const [fileName, setFileName] = useState("");
    const [threshold, setThreshold] = useState(50); // Default 50% for KOR-US
    const fileInputRef = useRef(null);

    useEffect(() => {
        setTimeout(() => setLoading(false), 800);
        if (window.lucide) window.lucide.createIcons();
    }, []);

    // Re-calculate metrics whenever bomData or threshold changes
    useEffect(() => {
        if (bomData.length > 0) {
            calculateMetrics(bomData);
        }
    }, [bomData, threshold]);

    // Handle initial file upload
    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setFileName(file.name);
        setLoading(true);

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const bstr = evt.target.result;
                const workbook = XLSX.read(bstr, { type: 'binary' });
                const wsname = workbook.SheetNames[0];
                const ws = workbook.Sheets[wsname];
                const data = XLSX.utils.sheet_to_json(ws);

                // Identify Finished Good
                let finishedGoodHeading = null;
                const finishedGood = data.find(item => item.Level === 0 || item.Level === '0');
                if (finishedGood && finishedGood.HS_Code) {
                    finishedGoodHeading = String(finishedGood.HS_Code).substring(0, 4);
                }

                // Process initial data
                const processedData = data.map((item, index) => {
                    const itemHeading = item.HS_Code ? String(item.HS_Code).substring(0, 4) : '';

                    // Auto-calculate Total Value if missing
                    let totalVal = item.Total_Value;
                    if (!totalVal && item.Unit_Price && item.Quantity) {
                        totalVal = item.Unit_Price * item.Quantity;
                    }

                    return {
                        ...item,
                        id: index,
                        hsHeading: itemHeading,
                        Total_Value: totalVal,
                        // We will check CTSH dynamically in the render or metric calc
                        isFinishedGood: (item.Level === 0 || item.Level === '0'),
                        finishedGoodHeading: finishedGoodHeading
                    };
                });

                setBomData(processedData);

            } catch (error) {
                console.error("Error reading file:", error);
                alert("Error parsing Excel file. Please ensure it matches the template.");
            } finally {
                setLoading(false);
            }
        };
        reader.readAsBinaryString(file);
    };

    // Core Calculation Engine
    const calculateMetrics = (data) => {
        // Find Finished Good
        const finishedGood = data.find(item => item.isFinishedGood);

        if (!finishedGood || !finishedGood.Unit_Price) {
            setSummary(prev => ({ ...prev, status: 'Error: No Price' }));
            return;
        }

        const fobPrice = parseFloat(finishedGood.Unit_Price);
        const finishedHeading = finishedGood.finishedGoodHeading;

        // Calculate VNM
        let vnm = 0;
        let localizationCandidates = [];

        data.forEach(item => {
            if (item.isFinishedGood) return;

            // Recalculate CTSH Status for each item based on CURRENT Origin_Status
            const isNonOriginating = item.Origin_Status === 'N';
            item.ctshStatus = 'PASS';

            if (isNonOriginating && finishedHeading && item.hsHeading === finishedHeading) {
                item.ctshStatus = 'FAIL';
            }

            if (isNonOriginating) {
                const val = parseFloat(item.Total_Value) || 0;
                vnm += val;

                // Add to candidates list (Target Costing)
                localizationCandidates.push({
                    ...item,
                    impact: val,
                    reason: item.ctshStatus === 'FAIL' ? 'CTSH FAIL + RVC Impact' : 'RVC Impact Only'
                });
            }
        });

        const rvcValue = ((fobPrice - vnm) / fobPrice) * 100;
        const rvcPercentage = rvcValue.toFixed(2);
        const isPass = rvcValue >= threshold;

        setSummary({
            rvc: rvcPercentage,
            status: isPass ? 'PASS' : 'FAIL',
            costImpact: vnm, // VNM
            fob: fobPrice
        });

        // Generate Optimization Suggestions (Smart Logic)
        // Sort by:
        // 1. Items that fail CTSH (Priority)
        // 2. High Value (Impact)
        localizationCandidates.sort((a, b) => {
            if (a.ctshStatus === 'FAIL' && b.ctshStatus !== 'FAIL') return -1;
            if (b.ctshStatus === 'FAIL' && a.ctshStatus !== 'FAIL') return 1;
            return b.impact - a.impact; // Descending Value
        });

        setSuggestions(localizationCandidates.slice(0, 3)); // Top 3
    };

    // Toggle Origin Logic
    const toggleOrigin = (id) => {
        setBomData(prevData => {
            return prevData.map(item => {
                if (item.id === id) {
                    const newStatus = item.Origin_Status === 'N' ? 'Y' : 'N';
                    return { ...item, Origin_Status: newStatus };
                }
                return item;
            });
        });
    };

    const downloadTemplate = () => {
        const wb = XLSX.utils.book_new();
        const ws_data = [
            ["Level", "Part_No", "HS_Code", "Origin_Status", "Unit_Price", "Quantity"],
            [0, "Engine Assy (Finished Good)", "8708.10.0000", "Y", 2000, 1],
            [1, "Cylinder Block", "8409.91.0000", "N", 500, 1],
            [1, "Piston", "8409.91.1000", "N", 50, 4],
            [1, "Crankshaft", "8483.10.0000", "N", 300, 1],
            [1, "Connecting Rod", "8409.91.0000", "Y", 40, 4],
            [1, "Valve", "8409.91.0000", "N", 10, 16]
        ];
        const ws = XLSX.utils.aoa_to_sheet(ws_data);
        XLSX.utils.book_append_sheet(wb, ws, "BOM");
        XLSX.writeFile(wb, "FTA_Template.xlsx");
    };

    const triggerUpload = () => {
        fileInputRef.current.click();
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-900">
                <div className="text-center">
                    <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                    <h2 className="text-xl font-semibold text-slate-300">Processing Data...</h2>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen p-6">
            <header className="mb-6 flex justify-between items-center glass-panel p-4 rounded-xl">
                <div>
                    <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-500">
                        FTA Origin Simulator
                    </h1>
                    <p className="text-slate-400 text-sm">Real-time Preference Analysis & Gating</p>
                </div>
                <div className="flex gap-4 items-center">
                    <div className="flex items-center gap-2 bg-slate-800 rounded-lg p-1 border border-slate-700">
                        <button onClick={() => setThreshold(50)} className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${threshold === 50 ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}>KOR-US (50%)</button>
                        <button onClick={() => setThreshold(45)} className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${threshold === 45 ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}>KOR-EU (45%)</button>
                    </div>
                    <div className="h-6 w-px bg-slate-700 mx-2"></div>
                    <button onClick={downloadTemplate} className="text-blue-400 text-xs hover:underline flex items-center gap-1">
                        <i data-lucide="download" className="w-3 h-3"></i> Tmpl
                    </button>
                    <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept=".xlsx, .xls" />
                    <button onClick={triggerUpload} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition shadow-lg shadow-blue-500/20 font-medium text-sm flex items-center gap-2">
                        <i data-lucide="upload-cloud" className="w-4 h-4"></i> {fileName || "Upload BOM"}
                    </button>
                </div>
            </header>

            {/* Top Dashboard: Metrics & Recommendations Side-by-Side */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">

                {/* Metrics Column (Span 2) */}
                <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="glass-card relative overflow-hidden">
                        <div className={`absolute top-0 right-0 p-4 opacity-10`}>
                            <i data-lucide={summary.status === 'PASS' ? 'check-circle' : 'alert-circle'} className="w-24 h-24"></i>
                        </div>
                        <h3 className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">Origin Status</h3>
                        <div className="flex items-end gap-3 z-10 relative">
                            <span className={`text-3xl font-bold ${summary.status === 'PASS' ? 'text-green-400' : 'text-red-400'}`}>
                                {summary.status}
                            </span>
                        </div>
                    </div>

                    <div className="glass-card">
                        <h3 className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">RVC Percentage</h3>
                        <div className="flex items-end gap-3">
                            <span className={`text-3xl font-bold ${parseFloat(summary.rvc) >= threshold ? 'text-blue-400' : 'text-yellow-400'}`}>
                                {summary.rvc}%
                            </span>
                        </div>
                        <div className="w-full bg-slate-700 h-1.5 mt-4 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full transition-all duration-500 ${parseFloat(summary.rvc) >= threshold ? 'bg-blue-500' : 'bg-yellow-500'}`} style={{ width: `${Math.min(parseFloat(summary.rvc), 100)}%` }}></div>
                        </div>
                    </div>

                    <div className="glass-card">
                        <h3 className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">Non-Originating Val</h3>
                        <div className="flex items-end gap-3">
                            <span className="text-3xl font-bold text-white">${summary.costImpact ? summary.costImpact.toLocaleString(undefined, { maximumFractionDigits: 0 }) : '0'}</span>
                        </div>
                        <p className="text-xs text-slate-500 mt-2">Localization Target</p>
                    </div>
                </div>

                {/* Suggestions Column (Span 1) */}
                <div className="glass-card border-l-4 border-l-purple-500">
                    <h3 className="text-purple-400 text-xs font-semibold uppercase tracking-wider mb-3 flex items-center gap-2">
                        <i data-lucide="sparkles" className="w-3 h-3"></i> AI Recommendations
                    </h3>
                    {suggestions.length === 0 ? (
                        <p className="text-sm text-slate-500">No suggestions available.</p>
                    ) : (
                        <div className="space-y-3">
                            {suggestions.map((item, idx) => (
                                <div key={idx} className="flex justify-between items-center group cursor-pointer hover:bg-white/5 p-2 rounded-lg transition" onClick={() => toggleOrigin(item.id)}>
                                    <div>
                                        <div className="text-sm font-medium text-slate-200">{item.Part_No}</div>
                                        <div className="text-xs text-slate-500">Impact: ${item.impact.toLocaleString()}</div>
                                    </div>
                                    <div className="text-right">
                                        {item.ctshStatus === 'FAIL' && <span className="text-[10px] bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded mr-1">CTSH</span>}
                                        <span className="text-xs text-purple-400 group-hover:underline">Localize</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

            </div>

            <section className="glass-panel rounded-xl p-6 animate-fade-in" style={{ animationDelay: '0.1s' }}>
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-lg font-semibold text-white">BOM Structure & Gating</h2>
                    <div className="flex gap-2">
                        <input type="text" placeholder="Search Part No..." className="bg-slate-800 border border-slate-700 text-slate-200 text-sm rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 outline-none" />
                    </div>
                </div>

                {bomData.length === 0 ? (
                    <div className="text-center py-12 text-slate-500">
                        <i data-lucide="file-spreadsheet" className="w-12 h-12 mx-auto mb-3 opacity-50"></i>
                        <p>No BOM data loaded.</p>
                        <p className="text-sm">Upload an Excel file to begin simulation.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="premium-table text-sm">
                            <thead>
                                <tr>
                                    <th>Level</th>
                                    <th>Part No</th>
                                    <th>HS Code</th>
                                    <th>Origin (Click to Toggle)</th>
                                    <th>CTSH Check</th>
                                    <th>Unit Price</th>
                                    <th>Total Value</th>
                                </tr>
                            </thead>
                            <tbody>
                                {bomData.map((item) => (
                                    <tr key={item.id} className={item.ctshStatus === 'FAIL' ? 'bg-red-500/5' : ''}>
                                        <td className="text-slate-400 pl-4">{item.Level}</td>
                                        <td className="font-medium text-white">{item.Part_No}</td>
                                        <td>
                                            <span className="px-2 py-1 rounded bg-slate-700/50 text-slate-300 font-mono text-xs">
                                                {item.hsHeading || 'N/A'}
                                            </span>
                                        </td>
                                        <td>
                                            {!item.isFinishedGood ? (
                                                <button
                                                    onClick={() => toggleOrigin(item.id)}
                                                    className={`status-badge cursor-pointer hover:opacity-80 transition ${item.Origin_Status === 'Y' ? 'status-success' : 'status-error'}`}
                                                >
                                                    {item.Origin_Status === 'Y' ? 'Originating (KOR)' : 'Non-Originating'}
                                                </button>
                                            ) : (
                                                <span className="text-slate-500 text-xs">Finished Good</span>
                                            )}
                                        </td>
                                        <td>
                                            {!item.isFinishedGood && (
                                                <span className={`status-badge ${item.ctshStatus === 'PASS' ? 'status-success' : 'status-error'}`}>
                                                    {item.ctshStatus}
                                                </span>
                                            )}
                                        </td>
                                        <td className="text-slate-300">
                                            {item.Unit_Price ? `$${parseFloat(item.Unit_Price).toFixed(2)}` : '-'}
                                        </td>
                                        <td className="text-slate-300">
                                            {item.Total_Value ? `$${parseFloat(item.Total_Value).toLocaleString()}` : '-'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
};

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);

setTimeout(() => {
    if (window.lucide) {
        window.lucide.createIcons();
    }
}, 1000);
