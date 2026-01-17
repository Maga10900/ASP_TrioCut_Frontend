import { useState, useEffect } from 'react';
import { DollarSign, Calendar, TrendingUp, Loader2, RefreshCw } from 'lucide-react';
import api from '../api';

export function AdminIncome() {
    const [loading, setLoading] = useState(true);
    const [warning, setWarning] = useState(null);
    const [stats, setStats] = useState({
        daily: { amount: 0, count: 0 },
        weekly: { amount: 0, count: 0 },
        monthly: { amount: 0, count: 0 },
        todayProjected: { amount: 0, count: 0 }, // Projected income if all today's appointments are completed
        weeklyProjected: { amount: 0, count: 0 }, // Projected income if all this week's appointments are completed
        monthlyProjected: { amount: 0, count: 0 } // Projected income if all this month's appointments are completed
    });

    const calculateStats = (appointments) => {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const endOfToday = new Date(today);
        endOfToday.setHours(23, 59, 59, 999); // End of today

        // Start of week (Sunday)
        const startOfWeek = new Date(today);
        startOfWeek.setDate(today.getDate() - today.getDay());

        // Start of month
        const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

        let daily = { amount: 0, count: 0 }; // Expired appointments (past confirmed)
        let weekly = { amount: 0, count: 0 }; // Expired appointments this week
        let monthly = { amount: 0, count: 0 }; // Expired appointments this month
        let todayProjected = { amount: 0, count: 0 }; // All of today's confirmed appointments (both expired and upcoming)
        let weeklyProjected = { amount: 0, count: 0 }; // All of this week's confirmed appointments (both expired and upcoming)
        let monthlyProjected = { amount: 0, count: 0 }; // All of this month's confirmed appointments (both expired and upcoming)
        
        // End of week and month for projected calculations
        const endOfWeek = new Date(startOfWeek);
        endOfWeek.setDate(startOfWeek.getDate() + 6);
        endOfWeek.setHours(23, 59, 59, 999);
        
        const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        endOfMonth.setHours(23, 59, 59, 999);

        appointments.forEach(appt => {
            // Check if status is Confirmed (1)
            // Note: API might return status as number or string, so use loose equality or parse
            const status = typeof appt.status === 'number' ? appt.status : parseInt(appt.status, 10);
            if (status !== 1) return; // Only count confirmed appointments

            // Handle date extraction - try multiple field names
            const apptDateValue = appt.appointmentDate || appt.date || appt.AppointmentDate;
            if (!apptDateValue) return;

            // Parse the appointment date - handle both ISO strings and other formats
            let apptDate = new Date(apptDateValue);
            if (isNaN(apptDate.getTime())) {
                console.warn('Invalid appointment date:', apptDateValue, appt);
                return; // Skip invalid dates
            }

            // If the date string doesn't include time info, check if we have a separate time field
            // Otherwise, if it's a date-only string, we'll assume it means the start of that day
            // But for "expired" check, we should consider that if no time is specified,
            // it might mean the appointment is for that entire day, so it's expired only after end of day
            const dateString = apptDateValue.toString();
            const hasTimeInfo = dateString.includes('T') || 
                               /\d{1,2}:\d{2}/.test(dateString) || 
                               appt.time || 
                               appt.appointmentTime;

            // Extract price - Prioritize ServicePrice as requested
            const price = appt.ServicePrice || appt.servicePrice || appt.price || (appt.service && appt.service.price) || 0;

            // Check if appointment is expired by comparing FULL datetime (including time)
            // An appointment is expired only if its date+time has passed the current date+time
            // If no time info is provided, consider it expired only if we're past end of that day
            let isExpired;
            if (!hasTimeInfo) {
                // If no time info, consider expired only after end of appointment day
                const endOfApptDay = new Date(apptDate.getFullYear(), apptDate.getMonth(), apptDate.getDate(), 23, 59, 59, 999);
                isExpired = now.getTime() > endOfApptDay.getTime();
            } else {
                // Has time info, compare actual appointment time with current time
                isExpired = apptDate.getTime() < now.getTime();
            }

            // Check if appointment is today (date only, regardless of time)
            const apptDateOnly = new Date(apptDate.getFullYear(), apptDate.getMonth(), apptDate.getDate());
            const todayDateOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
            const isToday = apptDateOnly.getTime() === todayDateOnly.getTime();

            // Debug logging for development - log all appointments for today to see what's happening
            if (import.meta.env.DEV && isToday) {
                const timeDiffMs = now.getTime() - apptDate.getTime();
                const timeDiffMinutes = Math.round(timeDiffMs / (1000 * 60));
                console.log('=== Appointment Debug (Today) ===', {
                    appointmentId: appt.id || appt.appointmentId,
                    rawDateValue: apptDateValue,
                    parsedAppointmentDate: apptDate.toISOString(),
                    appointmentLocalTime: apptDate.toLocaleString(),
                    currentTime: now.toISOString(),
                    currentLocalTime: now.toLocaleString(),
                    isExpired,
                    timeDifferenceMinutes: timeDiffMinutes,
                    timeDifferenceMs: timeDiffMs,
                    appointmentTimestamp: apptDate.getTime(),
                    currentTimestamp: now.getTime(),
                    price,
                    hasTimeInfo
                });
            }

            // Check if appointment is in this week (between start and end of week)
            const isThisWeek = apptDate >= startOfWeek && apptDate <= endOfWeek;
            
            // Check if appointment is in this month (between start and end of month)
            const isThisMonth = apptDate >= startOfMonth && apptDate <= endOfMonth;

            // PROJECTED INCOME: All confirmed appointments in the period (both expired and upcoming)
            // Today's projected income
            if (isToday) {
                todayProjected.amount += price;
                todayProjected.count++;
            }
            
            // This week's projected income
            if (isThisWeek) {
                weeklyProjected.amount += price;
                weeklyProjected.count++;
            }
            
            // This month's projected income
            if (isThisMonth) {
                monthlyProjected.amount += price;
                monthlyProjected.count++;
            }

            // EXPIRED INCOME: Only count expired (past) appointments - must be actually expired (time has passed)
            if (!isExpired) return; // Skip future appointments for expired income calculation

            // Daily expired income (Today's expired appointments)
            if (isToday) {
                daily.amount += price;
                daily.count++;
            }

            // Weekly expired income (Expired appointments this week)
            // Check if appointment date is within this week range
            if (isThisWeek) {
                weekly.amount += price;
                weekly.count++;
            }

            // Monthly expired income (Expired appointments this month)
            // Check if appointment date is within this month range
            if (isThisMonth) {
                monthly.amount += price;
                monthly.count++;
            }
        });

        setStats({ 
            daily, 
            weekly, 
            monthly, 
            todayProjected, 
            weeklyProjected, 
            monthlyProjected 
        });
    };

    const fetchData = async () => {
        setLoading(true);
        setWarning(null);
        try {
            // Fetch all appointments (large size to get everything for calcs)
            // Limitations: If there are thousands, this might need backend aggregation.
            // For now, fetching page 1 with 1000 items as per architecture.
            const response = await api.appointment.getAllAppointments({ Page: 1, Size: 1000 });

            let appointmentsList = [];
            if (Array.isArray(response)) {
                appointmentsList = response;
            } else if (response?.data) {
                appointmentsList = Array.isArray(response.data) ? response.data : (response.data?.items || []);
            } else if (response?.items) {
                appointmentsList = response.items;
            } else if (response?.result) {
                appointmentsList = Array.isArray(response.result) ? response.result : (response.result?.items || []);
            }

            calculateStats(appointmentsList);
        } catch (err) {
            console.error('Error fetching appointments for income:', err);
            setWarning('Failed to load income data.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const IncomeCard = ({ title, amount, count, icon: Icon, colorClass }) => (
        <div className="bg-white rounded-xl shadow-md p-6 border border-stone-100 flex items-center justify-between">
            <div>
                <p className="text-stone-500 font-medium mb-1">{title}</p>
                <h3 className="text-3xl font-bold text-stone-800">${amount.toLocaleString()}</h3>
                <p className="text-sm text-stone-400 mt-2">{count} appointments</p>
            </div>
            <div className={`w-16 h-16 rounded-full flex items-center justify-center ${colorClass}`}>
                <Icon className="w-8 h-8 text-white" />
            </div>
        </div>
    );

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-2xl font-bold text-stone-800">Income Overview</h2>
                    <p className="text-sm text-stone-500 mt-1">
                        Current time: {new Date().toLocaleString()} | 
                        Expired appointments are those where the appointment time has passed
                    </p>
                </div>
                <button
                    onClick={fetchData}
                    className="p-2 text-amber-600 hover:bg-amber-50 rounded-full transition-colors"
                    title="Refresh Data"
                >
                    <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
                </button>
            </div>

            {warning && (
                <div className="bg-amber-50 text-amber-800 p-4 rounded-lg border border-amber-200 mb-4">
                    {warning}
                </div>
            )}

            {loading && !stats.daily.amount && !stats.todayProjected.amount ? (
                <div className="flex justify-center py-12">
                    <Loader2 className="w-8 h-8 text-amber-600 animate-spin" />
                </div>
            ) : (
                <>
                    {/* Expired Income Section */}
                    <div>
                        <h3 className="text-lg font-semibold text-stone-700 mb-4">Income from Expired Appointments</h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <IncomeCard
                                title="Today (Expired)"
                                amount={stats.daily.amount}
                                count={stats.daily.count}
                                icon={DollarSign}
                                colorClass="bg-green-500"
                            />
                            <IncomeCard
                                title="This Week (Expired)"
                                amount={stats.weekly.amount}
                                count={stats.weekly.count}
                                icon={Calendar}
                                colorClass="bg-blue-500"
                            />
                            <IncomeCard
                                title="This Month (Expired)"
                                amount={stats.monthly.amount}
                                count={stats.monthly.count}
                                icon={TrendingUp}
                                colorClass="bg-purple-500"
                            />
                        </div>
                    </div>

                    {/* Projected Income Section */}
                    <div>
                        <h3 className="text-lg font-semibold text-stone-700 mb-4">Projected Income (If All Appointments Are Completed)</h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <IncomeCard
                                title="Today's Projected"
                                amount={stats.todayProjected.amount}
                                count={stats.todayProjected.count}
                                icon={DollarSign}
                                colorClass="bg-amber-500"
                            />
                            <IncomeCard
                                title="This Week's Projected"
                                amount={stats.weeklyProjected.amount}
                                count={stats.weeklyProjected.count}
                                icon={Calendar}
                                colorClass="bg-orange-500"
                            />
                            <IncomeCard
                                title="This Month's Projected"
                                amount={stats.monthlyProjected.amount}
                                count={stats.monthlyProjected.count}
                                icon={TrendingUp}
                                colorClass="bg-pink-500"
                            />
                        </div>
                        <div className="mt-4 bg-white rounded-xl shadow-md p-6 border border-stone-100">
                            <p className="text-stone-600 mb-2">
                                <strong>Projected Income Summary:</strong>
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-stone-500">
                                <div>
                                    <p><strong>Today:</strong> ${stats.todayProjected.amount.toLocaleString()}</p>
                                    <p>All of today's confirmed appointments ({stats.todayProjected.count} total)</p>
                                    {stats.todayProjected.count > stats.daily.count && (
                                        <p className="text-amber-600 mt-1">
                                            {stats.todayProjected.count - stats.daily.count} appointment(s) still upcoming today.
                                        </p>
                                    )}
                                </div>
                                <div>
                                    <p><strong>This Week:</strong> ${stats.weeklyProjected.amount.toLocaleString()}</p>
                                    <p>All of this week's confirmed appointments ({stats.weeklyProjected.count} total)</p>
                                    {stats.weeklyProjected.count > stats.weekly.count && (
                                        <p className="text-amber-600 mt-1">
                                            {stats.weeklyProjected.count - stats.weekly.count} appointment(s) still upcoming this week.
                                        </p>
                                    )}
                                </div>
                                <div>
                                    <p><strong>This Month:</strong> ${stats.monthlyProjected.amount.toLocaleString()}</p>
                                    <p>All of this month's confirmed appointments ({stats.monthlyProjected.count} total)</p>
                                    {stats.monthlyProjected.count > stats.monthly.count && (
                                        <p className="text-amber-600 mt-1">
                                            {stats.monthlyProjected.count - stats.monthly.count} appointment(s) still upcoming this month.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </>
            )}

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-800">
                <p><strong>Note:</strong></p>
                <ul className="list-disc list-inside mt-2 space-y-1">
                    <li><strong>Expired Income:</strong> Calculated from past (expired) appointments that are marked as <strong>Confirmed</strong>. An appointment is considered expired only when its scheduled date and time have passed.</li>
                    <li><strong>Projected Income:</strong> Shows the total income if all confirmed appointments in the period are completed. This includes both expired (completed) and upcoming (not yet expired) appointments for the selected period (Today, This Week, or This Month).</li>
                </ul>
            </div>
        </div>
    );
}
