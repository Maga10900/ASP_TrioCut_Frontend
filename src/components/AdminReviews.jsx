import { useState, useEffect } from 'react';
import { Trash2, RefreshCw, Star } from 'lucide-react';
import api from '../api';

export function AdminReviews() {
    const [reviews, setReviews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [deleting, setDeleting] = useState(null);
    const [warning, setWarning] = useState(null);
    const [success, setSuccess] = useState(null);

    // Fetch reviews and barbers
    const fetchData = async () => {
        setLoading(true);
        setWarning(null);
        try {
            // Fetch Barbers first (independent)
            let barbersResponse = [];
            try {
                barbersResponse = await api.barber.getAllBarbers({ Page: 1, Size: 100 });
            } catch (e) { console.warn('Barber fetch failed', e); }

            // Fetch Reviews (independent)
            let reviewsResponse = [];
            try {
                reviewsResponse = await api.review.getAllReviews({ Page: 1, Size: 100 });
            } catch (e) {
                console.error('Review fetch failed', e);
                throw e; // We still want to catch this in the main block to set error
            }

            // Process Barbers
            let barbersList = [];
            if (Array.isArray(barbersResponse)) {
                barbersList = barbersResponse;
            } else if (barbersResponse?.data) {
                barbersList = Array.isArray(barbersResponse.data) ? barbersResponse.data : (barbersResponse.data?.items || []);
            } else if (barbersResponse?.items) {
                barbersList = barbersResponse.items;
            } else if (barbersResponse?.result) {
                barbersList = Array.isArray(barbersResponse.result) ? barbersResponse.result : (barbersResponse.result?.items || []);
            }

            const barberMap = new Map();
            barbersList.forEach(b => {
                barberMap.set(b.id, `${b.firstName} ${b.lastName}`);
            });

            // Process Reviews
            let reviewsList = [];
            if (Array.isArray(reviewsResponse)) {
                reviewsList = reviewsResponse;
            } else if (reviewsResponse?.data) {
                reviewsList = Array.isArray(reviewsResponse.data) ? reviewsResponse.data : (reviewsResponse.data?.items || []);
            } else if (reviewsResponse?.items) {
                reviewsList = reviewsResponse.items;
            } else if (reviewsResponse?.result) {
                reviewsList = Array.isArray(reviewsResponse.result) ? reviewsResponse.result : (reviewsResponse.result?.items || []);
            }

            const transformedReviews = reviewsList.map(r => {
                // Resolve Barber Name
                let barberName = 'Unknown Barber';
                const barberId = r.barberId || r.barber_id || (r.barber && r.barber.id);

                if (barberId && barberMap.has(barberId)) {
                    barberName = barberMap.get(barberId);
                } else if (r.barberName) {
                    barberName = r.barberName;
                } else if (r.barber && (r.barber.firstName || r.barber.lastName)) {
                    barberName = `${r.barber.firstName || ''} ${r.barber.lastName || ''}`;
                }

                // Resolve Author Name
                let authorName = 'Anonymous';
                if (r.customerName) authorName = r.customerName;
                else if (r.customerFirstName || r.customerLastName) authorName = `${r.customerFirstName || ''} ${r.customerLastName || ''}`;
                else if (r.author) authorName = r.author;

                return {
                    id: r.id || r.reviewId,
                    author: authorName,
                    barberId: barberId,
                    barberName: barberName,
                    rating: r.rating || 5,
                    comment: r.comment || r.text || r.reviewText || '',
                    date: r.createdDate || r.date || r.reviewDate
                };
            });

            setReviews(transformedReviews);
        } catch (err) {
            console.error('Error fetching data:', err);
            setWarning('Failed to load reviews.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this review?')) return;

        setDeleting(id);
        try {
            await api.review.deleteReview(id);
            setSuccess('Review deleted successfully');
            fetchData();
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error('Error deleting review:', err);
            setWarning('Failed to delete review');
        } finally {
            setDeleting(null);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-amber-950">Reviews Management</h2>
                    <p className="text-amber-700 mt-1">View and delete customer reviews (Admin only)</p>
                    {success && (
                        <div className="mt-2 p-3 bg-green-50 border border-green-200 rounded-md">
                            <p className="text-sm text-green-700 font-medium">{success}</p>
                        </div>
                    )}
                    {warning && (
                        <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-md">
                            <p className="text-sm text-amber-800 font-medium">{warning}</p>
                        </div>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={fetchData}
                        disabled={loading}
                        className="px-4 py-2 border border-amber-300 text-amber-900 hover:bg-amber-50 rounded-md transition-colors flex items-center gap-2"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        Refresh
                    </button>
                </div>
            </div>

            {/* Reviews List */}
            <div className="bg-white border border-amber-200 rounded-lg shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-amber-50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-amber-900 uppercase tracking-wider">Author</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-amber-900 uppercase tracking-wider">Barber</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-amber-900 uppercase tracking-wider">Rating</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-amber-900 uppercase tracking-wider">Comment</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-amber-900 uppercase tracking-wider">Date</th>
                                <th className="px-6 py-3 text-right text-xs font-medium text-amber-900 uppercase tracking-wider">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-amber-100">
                            {loading ? (
                                <tr>
                                    <td colSpan="6" className="px-6 py-8 text-center text-amber-700">Loading...</td>
                                </tr>
                            ) : reviews.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="px-6 py-8 text-center text-amber-700">No reviews found.</td>
                                </tr>
                            ) : (
                                reviews.map((review) => (
                                    <tr key={review.id} className="hover:bg-amber-50">
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="text-base font-medium text-amber-950">{review.author}</div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="text-sm text-amber-900">{review.barberName}</div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="flex items-center">
                                                <span className="text-amber-900 font-medium mr-1">{review.rating}</span>
                                                <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="text-sm text-amber-900 max-w-xs truncate" title={review.comment}>
                                                {review.comment}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="text-sm text-amber-600">
                                                {review.date ? new Date(review.date).toLocaleDateString() : 'N/A'}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                            <div className="flex items-center justify-end gap-2">
                                                <button
                                                    onClick={() => handleDelete(review.id)}
                                                    className="p-2 text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                                    title="Delete"
                                                    disabled={deleting === review.id}
                                                >
                                                    {deleting === review.id ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
