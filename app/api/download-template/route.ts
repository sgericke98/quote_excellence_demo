import { NextRequest, NextResponse } from 'next/server';
import { readFileSync } from 'fs';
import { join } from 'path';

export async function GET(request: NextRequest) {
  try {
    // Get the template file path
    const templatePath = join(process.cwd(), 'Salesforce_Sentinel_Import_Template.xlsx');
    
    // Read the Excel file
    const fileBuffer = readFileSync(templatePath);
    
    // Set headers for file download
    const headers = new Headers();
    headers.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    headers.set('Content-Disposition', 'attachment; filename="Salesforce_Sentinel_Import_Template.xlsx"');
    headers.set('Content-Length', fileBuffer.length.toString());
    
    return new NextResponse(fileBuffer, {
      status: 200,
      headers,
    });
    
  } catch (error) {
    console.error('Error serving template file:', error);
    return NextResponse.json(
      { error: 'Template file not found' },
      { status: 404 }
    );
  }
}
