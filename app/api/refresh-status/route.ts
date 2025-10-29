import { NextRequest, NextResponse } from 'next/server';
import { ValidationService } from '@/lib/validation-service';

export async function POST(request: NextRequest) {
  try {
    console.log('🔄 API - Starting bulk status refresh...');
    
    await ValidationService.updateAllQuoteStatuses();
    
    console.log('✅ API - Bulk status refresh completed successfully');
    
    return NextResponse.json({ 
      success: true, 
      message: 'All quote statuses have been refreshed successfully' 
    });
  } catch (error) {
    console.error('❌ API - Error refreshing quote statuses:', error);
    
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to refresh quote statuses',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
